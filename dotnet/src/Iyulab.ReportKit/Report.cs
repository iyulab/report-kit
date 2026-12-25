using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace Iyulab.ReportKit;

/// <summary>Whether a report can be read.</summary>
public enum ReportState
{
    /// <summary>Whole.</summary>
    Ready,
    /// <summary>It can be read, but something in it could not be drawn.</summary>
    Flawed,
    /// <summary>It could not be made.</summary>
    Failed,
}

/// <summary>Something wrong with a report.</summary>
/// <param name="Code">For programs.</param>
/// <param name="Text">For people: whoever may read the report may read this.</param>
public record ReportProblem(string Code, string Text);

/// <summary>What a report was made from.</summary>
/// <param name="Title">Its name.</param>
/// <param name="Url">Untrusted: check the scheme before making it a link.</param>
/// <param name="Note">More words.</param>
public record ReportSource(string Title, string? Url = null, string? Note = null);

/// <summary>What a report covers: dates, both ends included, or times — ISO 8601.</summary>
public record ReportPeriod(string From, string To);

/// <summary>A report: markdown with a header of one field per line.</summary>
public sealed partial record Report
{
    /// <summary>When it is empty, reading gives the first heading, then the issue.</summary>
    public string Title { get; init; } = "";

    /// <summary>Key of the issue. Unique within one report, and in text order it is in time order.</summary>
    public string? Issue { get; init; }

    /// <summary>What it covers.</summary>
    public ReportPeriod? Period { get; init; }

    /// <summary>When it was made — ISO 8601 with an offset.</summary>
    public string? Made { get; init; }

    /// <summary>Whether it can be read.</summary>
    public ReportState State { get; init; }

    /// <summary>Why the state is flawed or failed.</summary>
    public IReadOnlyList<ReportProblem> Problems { get; init; } = [];

    /// <summary>What it was made from.</summary>
    public IReadOnlyList<ReportSource> Sources { get; init; } = [];

    /// <summary>Fields the contract does not name, kept when the report is written again. A number is read as text, so write it as text.</summary>
    public IReadOnlyDictionary<string, JsonNode> Extra { get; init; } = new OrderedDictionary<string, JsonNode>();

    /// <summary>Markdown after the header.</summary>
    public string Body { get; init; } = "";

    /// <summary>Reads a report. Any markdown is one: without a header the title is its first heading and the state is ready.</summary>
    public static Report Read(string text) => Read(text, out _);

    /// <summary>Reads a report.</summary>
    /// <param name="text">The document.</param>
    /// <param name="unread">Header lines that could not be understood. A state that is not understood reads as flawed, never as ready.</param>
    public static Report Read(string text, out IReadOnlyList<string> unread)
    {
        ArgumentNullException.ThrowIfNull(text);
        var (header, body) = Split(text.StartsWith('\uFEFF') ? text[1..] : text);
        var missed = new List<string>();
        var seen = new HashSet<string>();
        var extra = new OrderedDictionary<string, JsonNode>();
        var report = new Report { Body = body };
        var unknownState = false;
        foreach (var line in header)
        {
            if (Text.Trim(line).Length == 0 || line.StartsWith('#')) continue;
            var field = Field().Match(line);
            var name = field.Groups[1].Value;
            var next = field.Success && !seen.Contains(name) && ValueOf(Text.Trim(field.Groups[2].Value)) is { } value
                ? report.With(name, value, extra)
                : null;
            if (next is not null)
            {
                report = next;
                seen.Add(name);
            }
            else
            {
                missed.Add(line);
                unknownState |= name == "state";
            }
        }

        unread = missed;
        return report with
        {
            Title = FirstOf(report.Title, FirstHeading(body), report.Issue),
            State = unknownState && !seen.Contains("state") ? ReportState.Flawed : report.State,
            Extra = extra,
        };
    }

    /// <summary>
    /// Writes the report. The header always comes first and is written here, so a body — often the text of a model — that begins with
    /// a header of its own stays body and cannot set the state or the sources.
    /// </summary>
    /// <exception cref="InvalidOperationException">A field could not be read back.</exception>
    public string Write()
    {
        if (Made is not null && !IsTime(Made)) throw new InvalidOperationException("Made is not a time");
        var text = new StringBuilder("---\n");
        void Line(string name, JsonNode? value)
        {
            if (value is not null) text.Append(name).Append(": ").Append(TextOf(value)).Append('\n');
        }

        Line("title", Title.Length == 0 ? null : Title);
        Line("issue", Issue);
        Line("period", Period is null ? null : new JsonObject { ["from"] = Period.From, ["to"] = Period.To });
        Line("made", Made);
        Line("state", State switch
        {
            ReportState.Ready => "ready",
            ReportState.Flawed => "flawed",
            ReportState.Failed => "failed",
            _ => throw new InvalidOperationException("State is not one of the contract"),
        });
        Line("problems", Problems.Count == 0 ? null : new JsonArray([.. Problems.Select(p => new JsonObject { ["code"] = p.Code, ["text"] = p.Text })]));
        Line("sources", Sources.Count == 0 ? null : new JsonArray([.. Sources.Select(Source)]));
        foreach (var (name, value) in Extra)
        {
            if (Known.Contains(name)) continue;
            if (!Field().IsMatch(name + ":")) throw new InvalidOperationException($"\"{name}\" cannot be the name of a field");
            Line(name, value);
        }

        return text.Append("---\n").Append(Body).ToString();

        static JsonObject Source(ReportSource s)
        {
            var source = new JsonObject { ["title"] = s.Title };
            if (s.Url is not null) source["url"] = s.Url;
            if (s.Note is not null) source["note"] = s.Note;
            return source;
        }
    }

    private static readonly HashSet<string> Known = ["title", "issue", "period", "made", "state", "problems", "sources"];

    /// <summary>The report with a field set, or nothing when the value does not have the shape the contract gives it.</summary>
    private Report? With(string name, JsonNode value, OrderedDictionary<string, JsonNode> extra)
    {
        var text = AsText(value);
        switch (name)
        {
            case "title": return text is null ? null : this with { Title = text };
            case "issue": return text is null ? null : this with { Issue = text };
            case "made": return text is null || !IsTime(text) ? null : this with { Made = text };
            case "state":
                return text switch
                {
                    "ready" => this with { State = ReportState.Ready },
                    "flawed" => this with { State = ReportState.Flawed },
                    "failed" => this with { State = ReportState.Failed },
                    _ => null,
                };
            case "period":
                return value is JsonObject period && AsText(period["from"]) is { } from && AsText(period["to"]) is { } to
                    ? this with { Period = new(from, to) } : null;
            case "problems":
                return ListOf(value, p => AsText(p["code"]) is { } code && AsText(p["text"]) is { } words ? new ReportProblem(code, words) : null)
                    is { } problems ? this with { Problems = problems } : null;
            case "sources":
                return ListOf(value, s => AsText(s["title"]) is { } title && TextOrNone(s, "url") && TextOrNone(s, "note")
                    ? new ReportSource(title, AsText(s["url"]), AsText(s["note"])) : null)
                    is { } sources ? this with { Sources = sources } : null;
            default:
                extra[name] = value;
                return this;
        }

        static bool TextOrNone(JsonObject of, string name) => !of.ContainsKey(name) || AsText(of[name]) is not null;
    }

    private static List<T>? ListOf<T>(JsonNode value, Func<JsonObject, T?> read) where T : class
    {
        if (value is not JsonArray array) return null;
        var list = new List<T>();
        foreach (var node in array)
        {
            if (node is not JsonObject item || read(item) is not { } one) return null;
            list.Add(one);
        }

        return list;
    }

    private static string? AsText(JsonNode? value) => value is JsonValue v && v.TryGetValue(out string? text) ? text : null;

    /// <summary>A day of the calendar, and a time of day when there is one.</summary>
    private static bool IsTime(string text) => Time().IsMatch(text)
        && DateOnly.TryParseExact(text.AsSpan(0, 10), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out _);

    private static string FirstOf(params string?[] names) => names.FirstOrDefault(n => !string.IsNullOrEmpty(n)) ?? "";

    /// <summary>A header is there when the text begins with a rule, a field right after it, and another rule later. Otherwise it is all body.</summary>
    private static (string[] Header, string Body) Split(string text)
    {
        var lines = Text.LinesOf(text);
        var end = lines.Length < 2 ? -1 : Array.IndexOf(lines, "---", 1);
        return lines[0] != "---" || end < 0 || !Field().IsMatch(lines[1])
            ? ([], text)
            : (lines[1..end], string.Join('\n', lines[(end + 1)..]));
    }

    /// <summary>Nothing when it is not a value of the contract.</summary>
    private static JsonNode? ValueOf(string raw)
    {
        if (raw.Length == 0 || raw[0] is not ('"' or '[' or '{')) return raw;
        try
        {
            using var json = JsonDocument.Parse(raw);
            return NodeOf(json.RootElement);
        }
        catch (Exception e) when (e is JsonException or InvalidOperationException or ArgumentException)
        {
            return null;
        }
    }

    /// <summary>Of a name that is given twice the last counts, as in JavaScript.</summary>
    private static JsonNode? NodeOf(JsonElement value)
    {
        switch (value.ValueKind)
        {
            case JsonValueKind.Object:
                var fields = new JsonObject();
                foreach (var field in value.EnumerateObject()) fields[field.Name] = NodeOf(field.Value);
                return fields;
            case JsonValueKind.Array: return new JsonArray([.. value.EnumerateArray().Select(NodeOf)]);
            case JsonValueKind.String: return value.GetString();
            case JsonValueKind.Null: return null;
            default: return JsonValue.Create(value.Clone());
        }
    }

    /// <summary>Text as it is when any YAML reader would read the same text back, otherwise JSON on one line — which is YAML too.</summary>
    private static string TextOf(JsonNode value)
    {
        if (AsText(value) is { } plain && plain.Length > 0 && Rune.TryGetRuneAt(plain, 0, out var first)
            && (Rune.IsLetter(first) || Rune.IsNumber(first)) && !Marks().IsMatch(plain) && !Reserved().IsMatch(plain)) return plain;
        var json = new StringBuilder();
        Json(json, value);
        return json.ToString();
    }

    /// <summary>One space after <c>:</c> and <c>,</c>: older YAML readers need it.</summary>
    private static void Json(StringBuilder to, JsonNode? value)
    {
        switch (value)
        {
            case null:
                to.Append("null");
                break;
            case JsonObject { Count: 0 }:
                to.Append("{}");
                break;
            case JsonArray { Count: 0 }:
                to.Append("[]");
                break;
            case JsonObject fields:
                to.Append("{ ");
                foreach (var (at, field) in fields.Index())
                {
                    if (at > 0) to.Append(", ");
                    Quote(to, field.Key);
                    to.Append(": ");
                    Json(to, field.Value);
                }

                to.Append(" }");
                break;
            case JsonArray items:
                to.Append("[ ");
                foreach (var (at, item) in items.Index())
                {
                    if (at > 0) to.Append(", ");
                    Json(to, item);
                }

                to.Append(" ]");
                break;
            default:
                if (AsText(value) is { } text) Quote(to, text);
                else to.Append(value.ToJsonString());
                break;
        }
    }

    private static void Quote(StringBuilder to, string text)
    {
        to.Append('"');
        for (var i = 0; i < text.Length; i++)
        {
            var c = text[i];
            if (char.IsSurrogatePair(text, i))
            {
                to.Append(c).Append(text[++i]);
                continue;
            }

            switch (c)
            {
                case '"': to.Append("\\\""); break;
                case '\\': to.Append("\\\\"); break;
                case '\n': to.Append("\\n"); break;
                case '\r': to.Append("\\r"); break;
                case '\t': to.Append("\\t"); break;
                case '\b': to.Append("\\b"); break;
                case '\f': to.Append("\\f"); break;
                // Line ends to some YAML readers, and halves of a character.
                case < ' ' or '\u0085' or '\u2028' or '\u2029' or (>= '\uD800' and <= '\uDFFF'):
                    to.Append(CultureInfo.InvariantCulture, $"\\u{(int)c:x4}");
                    break;
                default: to.Append(c); break;
            }
        }

        to.Append('"');
    }

    private static string? FirstHeading(string body)
    {
        var lines = Text.LinesOf(body);
        foreach (var fence in Fence.Find(body)) Array.Fill(lines, "", fence.From, fence.To - fence.From + 1);
        foreach (var line in lines)
        {
            var match = Heading().Match(line);
            var heading = match.Success ? Text.Trim(Emphasis().Replace(match.Groups[1].Value, "")) : "";
            if (heading.Length > 0) return heading;
        }

        return null;
    }

    [GeneratedRegex(@"^([A-Za-z_][A-Za-z0-9_-]*):(?:[ \t]+(.*))?\z", RegexOptions.Singleline)]
    private static partial Regex Field();

    [GeneratedRegex(@"^[0-9]{4}-[0-9]{2}-[0-9]{2}(?:T(?:[01][0-9]|2[0-3]):[0-5][0-9](?::[0-5][0-9](?:\.[0-9]+)?)?(?:Z|[+-](?:[01][0-9]|2[0-3]):[0-5][0-9])?)?\z")]
    private static partial Regex Time();

    [GeneratedRegex(@"[\p{Cc}\u2028\u2029]|: | #|:\z|[\s\uFEFF]\z")]
    private static partial Regex Marks();

    [GeneratedRegex(@"^(?:true|false|null|yes|no|on|off|y|n|0[xob][0-9a-f]+|[0-9.,_:+\-e]*)\z", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex Reserved();

    [GeneratedRegex(@"^ {0,3}#{1,6}[ \t]+([^\u2028\u2029]*?)(?:[ \t]+#+)?[ \t]*\z")]
    private static partial Regex Heading();

    [GeneratedRegex(@"\*|`|__")]
    private static partial Regex Emphasis();
}
