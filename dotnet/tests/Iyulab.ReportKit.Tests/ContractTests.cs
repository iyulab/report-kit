using System.Diagnostics;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Iyulab.ReportKit.Tests;

internal static class ContractTests
{
    private static readonly Dictionary<string, FenceCheck> Fences = new()
    {
        ["figure"] = ReportBody.JsonFence(v =>
            v.ValueKind == JsonValueKind.Object && v.TryGetProperty("kind", out var kind) && kind.ValueKind == JsonValueKind.String ? null : "kind is missing"),
    };

    internal static IEnumerable<(string, Func<Task>)> All()
    {
        var cases = JsonNode.Parse(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "cases.json")))!.AsArray();
        foreach (var one in cases)
        {
            yield return ($"{one!["does"]}: {one["name"]}", () =>
            {
                Run(one.AsObject());
                return Task.CompletedTask;
            });
        }

        foreach (var (name, run) in Beyond) yield return (name, () => { run(); return Task.CompletedTask; });
    }

    private static void Run(JsonObject one)
    {
        var input = one["input"]!;
        var expect = one["expect"]!;
        JsonNode? actual = (string)one["does"]! switch
        {
            "read" => ReadOnly(expect.AsObject(), (string)input!),
            "write" => ReportOf(input.AsObject()).Write(),
            "clean" => ReportBody.Clean((string)input!),
            "check" => new JsonArray([.. ReportBody.Check((string)input!, new() { Fences = Fences, MinLength = (int?)one["minLength"] ?? 1 }).Select(p => (JsonNode)p.Code)]),
            "demote" => ReportBody.DemoteBlocks((string)input!, Fences),
            var other => throw new InvalidOperationException($"unknown case: {other}"),
        };
        Expect.True(JsonNode.DeepEquals(expect, actual), $"expected {expect.ToJsonString()}, got {actual?.ToJsonString()}");
    }

    /// <summary>The fields named in the expectation, as the case writes them.</summary>
    private static JsonObject ReadOnly(JsonObject expect, string text)
    {
        var report = Report.Read(text, out var unread);
        var result = new JsonObject();
        foreach (var (name, _) in expect)
        {
            result[name] = name switch
            {
                "title" => report.Title,
                "issue" => report.Issue,
                "period" => report.Period is null ? null : new JsonObject { ["from"] = report.Period.From, ["to"] = report.Period.To },
                "made" => report.Made,
                "state" => report.State switch { ReportState.Ready => "ready", ReportState.Flawed => "flawed", _ => "failed" },
                "problems" => new JsonArray([.. report.Problems.Select(p => new JsonObject { ["code"] = p.Code, ["text"] = p.Text })]),
                "sources" => new JsonArray([.. report.Sources.Select(Source)]),
                "extra" => new JsonObject(report.Extra.Select(f => KeyValuePair.Create(f.Key, (JsonNode?)f.Value.DeepClone()))),
                "unread" => new JsonArray([.. unread.Select(l => (JsonNode)l)]),
                "body" => report.Body,
                _ => throw new InvalidOperationException($"unknown field: {name}"),
            };
        }

        return result;

        static JsonObject Source(ReportSource s)
        {
            var source = new JsonObject { ["title"] = s.Title };
            if (s.Url is not null) source["url"] = s.Url;
            if (s.Note is not null) source["note"] = s.Note;
            return source;
        }
    }

    private static Report ReportOf(JsonObject fields)
    {
        var report = new Report();
        foreach (var (name, value) in fields)
        {
            report = name switch
            {
                "title" => report with { Title = (string)value! },
                "issue" => report with { Issue = (string)value! },
                "period" => report with { Period = new((string)value!["from"]!, (string)value["to"]!) },
                "state" => report with { State = Enum.Parse<ReportState>((string)value!, ignoreCase: true) },
                "body" => report with { Body = (string)value! },
                "extra" => report with { Extra = new OrderedDictionary<string, JsonNode>(value!.AsObject().Select(f => KeyValuePair.Create(f.Key, f.Value!))) },
                _ => throw new InvalidOperationException($"unknown field: {name}"),
            };
        }

        return report;
    }

    private static readonly (string, Action)[] Beyond =
    [
        ("writing and reading again gives the same report", () =>
        {
            var report = new Report
            {
                Title = "Costs: #3 \"west\"", Issue = "2026-12", Period = new("2026-12-01", "2026-12-31"), Made = "2027-01-01T06:00:00+09:00",
                State = ReportState.Flawed, Problems = [new("bad-block", "line\nbreak")], Sources = [new("기록", "https://example.com/?a=1#b")],
                Extra = new Dictionary<string, JsonNode>
                {
                    ["owner"] = "yes", ["plant"] = "3", ["tags"] = new JsonArray("a", new JsonObject { ["b"] = 1.5 }), ["note"] = " space ", ["empty"] = "", ["face"] = "😀",
                },
                Body = "---\nstate: ready\n---\n# Text\n",
            };
            var again = Report.Read(report.Write(), out var unread);
            Expect.Equal(0, unread.Count);
            Expect.Equal(report.Write(), again.Write());
            Expect.Equal(report.Title, again.Title);
            Expect.Equal(report.Problems[0], again.Problems[0]);
            Expect.Equal(report.Sources[0], again.Sources[0]);
            Expect.Equal(" space ", (string?)again.Extra["note"]);
            Expect.Equal(report.Body, again.Body);
        }),
        ("a name given twice in a value counts once", () => Expect.Equal("2", (string?)Report.Read("---\na: {\"b\": \"1\", \"b\": \"2\"}\n---\n").Extra["a"]["b"])),
        ("half a character in a value is not read", () =>
        {
            Report.Read("---\na: \"\\ud800\"\n---\n", out var unread);
            Expect.Equal(1, unread.Count);
        }),
        ("refuses to write what could not be read back", () =>
        {
            Expect.Throws<InvalidOperationException>(() => new Report { Made = "yesterday" }.Write());
            Expect.Throws<InvalidOperationException>(() => new Report { Extra = new Dictionary<string, JsonNode> { ["a b"] = "x" } }.Write());
        }),
        ("a bad block says which fence and why", () => Expect.Equal(new FoundProblem("bad-block", "figure: kind is missing", false),
            ReportBody.Check("```figure\n{}\n```", new() { Fences = Fences, MinLength = 1 }).Single())),
        ("empty text", () =>
        {
            Expect.Equal("", Report.Read("").Body);
            Expect.Equal("", ReportBody.Clean(""));
            Expect.Equal("empty", ReportBody.Check("").Single().Code);
        }),
        ("a long text is read in good time", () =>
        {
            static string Times(string text, int count) => string.Concat(Enumerable.Repeat(text, count));
            var text = $"{Times("`a ", 20_000)}\n{Times("> ", 5_000)}\n{Times("- ", 5_000)}x\n{Times("- ", 5_000)}x -\n{Times("<think>", 5_000)}";
            var clock = Stopwatch.StartNew();
            ReportBody.Clean(text);
            ReportBody.Check(text);
            Report.Read(text);
            Expect.True(clock.Elapsed < TimeSpan.FromSeconds(2), $"took {clock.Elapsed}");
        }),
    ];
}
