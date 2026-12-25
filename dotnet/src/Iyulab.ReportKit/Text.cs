using System.Text.RegularExpressions;

namespace Iyulab.ReportKit;

internal static partial class Text
{
    internal static string[] LinesOf(string text) => LineEnd().Split(text);

    /// <summary>Takes off what every implementation of the contract calls white space: a byte order mark is, U+0085 is not.</summary>
    internal static string Trim(string text)
    {
        var from = 0;
        var to = text.Length;
        while (from < to && IsSpace(text[from])) from++;
        while (to > from && IsSpace(text[to - 1])) to--;
        return text[from..to];
    }

    internal static bool IsSpace(char c) => c == '\uFEFF' || (c != '\u0085' && char.IsWhiteSpace(c));

    [GeneratedRegex(@"\r\n|\n|\r")]
    private static partial Regex LineEnd();
}
