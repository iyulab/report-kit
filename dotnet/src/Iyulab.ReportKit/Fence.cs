using System.Text;
using System.Text.RegularExpressions;

namespace Iyulab.ReportKit;

/// <summary>A fenced code block, by the lines it stands on.</summary>
/// <param name="Lang">First word after the opening marks, lower case.</param>
/// <param name="Body">Text between the marks, without the indentation or quote marks of what it stands in.</param>
/// <param name="From">Index of the opening line.</param>
/// <param name="To">Index of the last line that belongs to it.</param>
/// <param name="Open">Nothing ended it: the text stops inside.</param>
/// <param name="InfoAt">Where the text after the opening marks starts in the opening line.</param>
internal sealed partial record Fence(string Lang, string Body, int From, int To, bool Open, int InfoAt)
{
    /// <summary>A container is a quote, or a list item whose content is indented by so many columns.</summary>
    private const int Quote = -1;

    /// <summary>
    /// Finds the fenced code blocks the way CommonMark does: marks of any length, tildes, and fences inside lists and quotes, which
    /// end with what they stand in. Counting marks would call a text that shows fences in its code cut off.
    /// </summary>
    internal static List<Fence> Find(string text)
    {
        var fences = new List<Fence>();
        var lines = Text.LinesOf(text);
        var containers = new List<int>();
        // The line before was text that the next line may go on with, even without the marks of its containers.
        var paragraph = false;
        Fence? current = null;
        var marks = "";
        var indent = 0;
        var inside = new List<string>();

        void End(int to, bool open)
        {
            fences.Add(current! with { To = to, Open = open, Body = string.Join('\n', inside) });
            current = null;
        }

        for (var at = 0; at < lines.Length; at++)
        {
            var line = lines[at];
            var start = SpacesForTabs(line);
            var ruleFrom = RuleFrom(start);
            var (entered, rest) = Enter(start, containers);
            bool IsRule(string text) => start.Length - text.Length >= ruleFrom && Rule().IsMatch(text);

            if (current is not null)
            {
                if (entered == containers.Count)
                {
                    var closing = Closing().Match(rest).Groups[1].Value;
                    if (closing.Length >= marks.Length && closing[0] == marks[0]) End(at, false);
                    else inside.Add(rest[Math.Min(indent, IndentOf(rest))..]);
                    continue;
                }

                End(at - 1, false);
            }

            var blank = Text.Trim(rest).Length == 0;
            var begins = QuoteMark().IsMatch(rest) || ListItem().IsMatch(rest) || Opening().IsMatch(rest) || Heading().IsMatch(rest) || IsRule(rest);
            if (entered < containers.Count && paragraph && !begins && !blank) continue;
            containers.RemoveRange(entered, containers.Count - entered);
            while (!IsRule(rest))
            {
                var quote = QuoteMark().Match(rest);
                var mark = quote.Success ? quote : ListItem().Match(rest);
                if (!mark.Success) break;
                // An item without content yet: what follows stands one column after the mark.
                containers.Add(quote.Success ? Quote : mark.Length + (mark.Value.EndsWith(' ') ? 0 : 1));
                rest = rest[mark.Length..];
            }

            var opening = Opening().Match(rest);
            if (opening.Success)
            {
                paragraph = false;
                marks = opening.Groups[2].Success ? opening.Groups[2].Value : opening.Groups[3].Value;
                indent = opening.Groups[1].Length;
                var info = opening.Groups[4].Value;
                inside = [];
                current = new(FirstWord(info), "", at, at, true, line.Length - info.Length);
                continue;
            }

            paragraph = Text.Trim(rest).Length > 0 && !Heading().IsMatch(rest) && !IsRule(rest) && (paragraph || IndentOf(rest) < 4);
        }

        if (current is not null) End(lines.Length - 1, true);
        return fences;
    }

    /// <summary>Takes the marks and the indentation of the containers off a line, for as many of them as it goes on.</summary>
    private static (int Entered, string Line) Enter(string line, List<int> containers)
    {
        var from = 0;
        var entered = 0;
        foreach (var container in containers)
        {
            if (container == Quote)
            {
                var mark = QuoteMark().Match(line[from..]);
                if (!mark.Success) break;
                from += mark.Length;
            }
            else
            {
                var rest = line.AsSpan(from);
                var spaces = rest.IndexOfAnyExcept(' ');
                if (spaces < 0 || spaces >= container || Text.Trim(rest.ToString()).Length == 0) from = Math.Min(line.Length, from + container);
                else break;
            }

            entered++;
        }

        return (entered, line[from..]);
    }

    /// <summary>A tab at the start reaches the next column that is a multiple of four.</summary>
    private static string SpacesForTabs(string line)
    {
        var text = new StringBuilder();
        var at = 0;
        for (; at < line.Length && line[at] is ' ' or '\t'; at++) text.Append(' ', line[at] == '\t' ? 4 - (text.Length % 4) : 1);
        return text.Append(line, at, line.Length - at).ToString();
    }

    /// <summary>
    /// Where the end of a line begins that holds one mark and blanks: only there can a rule be. It is found once, because trying the
    /// whole pattern at every mark of a long nested list takes the square of its length.
    /// </summary>
    private static int RuleFrom(string line)
    {
        var from = line.Length;
        var mark = '\0';
        for (; from > 0; from--)
        {
            var c = line[from - 1];
            if (c is ' ' or '\t' || (c == mark && mark != '\0')) continue;
            if (mark != '\0' || c is not ('-' or '*' or '_')) break;
            mark = c;
        }

        return mark == '\0' ? int.MaxValue : from;
    }

    private static int IndentOf(string line)
    {
        var at = line.AsSpan().IndexOfAnyExcept(' ');
        return at < 0 ? line.Length : at;
    }

    private static string FirstWord(string info)
    {
        var text = Text.Trim(info);
        var end = 0;
        while (end < text.Length && !Text.IsSpace(text[end])) end++;
#pragma warning disable CA1308 // the names of fences are lower case
        return text[..end].ToLowerInvariant();
#pragma warning restore CA1308
    }

    [GeneratedRegex(@"^ {0,3}> ?")]
    private static partial Regex QuoteMark();

    /// <summary>The mark of a list item and the spaces its content stands after. Five spaces or more are one and indented code.</summary>
    [GeneratedRegex(@"^ {0,3}(?:[-+*]|[0-9]{1,9}[.)])(?: {1,4}(?=\S)| (?= {4})|(?= *\z))")]
    private static partial Regex ListItem();

    /// <summary>Backticks after ``` make it code in a line of text, not a fence.</summary>
    [GeneratedRegex(@"^( {0,3})(?:(`{3,})(?=[^`]*\z)|(~{3,}))([^\u2028\u2029]*)\z")]
    private static partial Regex Opening();

    [GeneratedRegex(@"^ {0,3}(`{3,}|~{3,})[ \t]*\z")]
    private static partial Regex Closing();

    [GeneratedRegex(@"^ {0,3}#{1,6}(?:[ \t]|\z)")]
    private static partial Regex Heading();

    [GeneratedRegex(@"^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*\z")]
    private static partial Regex Rule();
}
