using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Iyulab.ReportKit;

/// <summary>Says why the text of a fence cannot be drawn, or nothing when it can.</summary>
public delegate string? FenceCheck(string body);

/// <summary>What <see cref="ReportBody.Check"/> looks for.</summary>
public sealed record CheckOptions
{
    /// <summary>Fences that are drawn, by language in lower case. Others are code and are not looked into.</summary>
    public IReadOnlyDictionary<string, FenceCheck> Fences { get; init; } = new Dictionary<string, FenceCheck>();

    /// <summary>Shorter bodies are <c>empty</c>.</summary>
    public int MinLength { get; init; } = 50;
}

/// <summary>A problem found in a body.</summary>
/// <param name="Code"><c>empty</c>, <c>open-fence</c>, <c>open-reasoning</c> or <c>bad-block</c>.</param>
/// <param name="Text">For people.</param>
/// <param name="Remake">The text is not a whole report: only making it again helps.</param>
public sealed record FoundProblem(string Code, string Text, bool Remake) : ReportProblem(Code, Text);

/// <summary>Cleans and checks what a model wrote.</summary>
public static partial class ReportBody
{
    /// <summary>A check for a fence whose text is JSON: it must parse, and then pass <paramref name="check"/>.</summary>
    public static FenceCheck JsonFence(Func<JsonElement, string?>? check = null) => body =>
    {
        try
        {
            using var json = JsonDocument.Parse(body);
            return check?.Invoke(json.RootElement);
        }
        catch (JsonException)
        {
            return "not JSON";
        }
    };

    /// <summary>
    /// Takes the reasoning of a model off the text: <c>&lt;think&gt;…&lt;/think&gt;</c>, and everything before a <c>&lt;/think&gt;</c>
    /// whose beginning was cut away. Tags shown in code stay. A <c>&lt;think&gt;</c> that never ends is left for <see cref="Check"/>.
    /// </summary>
    public static string Clean(string text)
    {
        ArgumentNullException.ThrowIfNull(text);
        const string Close = "</think>";
        var rest = Text.Trim(text);
        // At the very start the tag is reasoning whatever is inside it, even half a fence.
        while (rest.StartsWith("<think>", StringComparison.OrdinalIgnoreCase))
        {
            var end = rest.IndexOf(Close, StringComparison.OrdinalIgnoreCase);
            if (end < 0) break;
            rest = Text.Trim(rest[(end + Close.Length)..]);
        }

        var cleaned = new StringBuilder();
        var from = 0;
        var openAt = -1;
        foreach (var (close, at, end) in ThinkTags(rest))
        {
            if (!close)
            {
                if (openAt < 0) openAt = at;
                continue;
            }

            if (openAt < 0) cleaned.Clear();
            else cleaned.Append(rest, from, openAt - from);
            from = end;
            openAt = -1;
        }

        return Text.Trim(cleaned.Append(rest, from, rest.Length - from).ToString());
    }

    /// <summary>Looks for what makes a body unfit to be kept as it is. Clean it first.</summary>
    public static IReadOnlyList<FoundProblem> Check(string body, CheckOptions? options = null)
    {
        ArgumentNullException.ThrowIfNull(body);
        options ??= new();
        var problems = new List<FoundProblem>();
        var length = Text.Trim(body).Length;
        if (length < options.MinLength) problems.Add(new("empty", $"The body has {length} characters, fewer than {options.MinLength}", true));
        var found = Fence.Find(body);
        if (found.Exists(f => f.Open)) problems.Add(new("open-fence", "The text stops inside a code fence", true));
        if (ThinkTags(body) is [.., { Close: false }]) problems.Add(new("open-reasoning", "The text stops inside its reasoning", true));
        foreach (var fence in found)
        {
            if (!fence.Open && ReasonOf(options.Fences, fence) is { } reason) problems.Add(new("bad-block", $"{fence.Lang}: {reason}", false));
        }

        return problems;
    }

    /// <summary>Turns the fences that cannot be drawn into <c>json</c> code. The data stays readable; only the drawing is missing.</summary>
    public static string DemoteBlocks(string body, IReadOnlyDictionary<string, FenceCheck> fences)
    {
        ArgumentNullException.ThrowIfNull(body);
        ArgumentNullException.ThrowIfNull(fences);
        var lines = Text.LinesOf(body);
        foreach (var fence in Fence.Find(body))
        {
            if (ReasonOf(fences, fence) is not null) lines[fence.From] = lines[fence.From][..fence.InfoAt] + "json";
        }

        return string.Join('\n', lines);
    }

    private static string? ReasonOf(IReadOnlyDictionary<string, FenceCheck> fences, Fence fence) =>
        fences.TryGetValue(fence.Lang, out var check) && check(fence.Body) is { Length: > 0 } reason ? reason : null;

    /// <summary>The <c>think</c> tags that are not shown in code. A fence that never ends hides nothing — the text was cut there.</summary>
    private static List<(bool Close, int At, int End)> ThinkTags(string text)
    {
        var shown = new HashSet<int>();
        foreach (var fence in Fence.Find(text))
        {
            for (var at = fence.From; !fence.Open && at <= fence.To; at++) shown.Add(at);
        }

        var tags = new List<(bool, int, int)>();
        var start = 0;
        foreach (var (index, line) in Text.LinesOf(text).Index())
        {
            if (!shown.Contains(index))
            {
                // Inline code is blanked, not cut out, so that places keep their number.
                var plain = InlineCode().Replace(line, code => new string(' ', code.Length));
                foreach (Match tag in Think().Matches(plain)) tags.Add((tag.Groups[1].Length > 0, start + tag.Index, start + tag.Index + tag.Length));
            }

            start += line.Length;
            if (start < text.Length) start += text.AsSpan(start).StartsWith("\r\n") ? 2 : 1;
        }

        return tags;
    }

    [GeneratedRegex("<(/?)think>", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex Think();

    [GeneratedRegex(@"(`+)(?!`)[^\u2028\u2029]*?(?<!`)\1(?!`)")]
    private static partial Regex InlineCode();
}
