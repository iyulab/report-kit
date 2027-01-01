# Iyulab.ReportKit

The issues of a report that is written again and again: which are due, catching up on missed ones, recording the ones that could not
be made. And the [document contract](https://github.com/iyulab/report-kit#the-document) of report-kit — reading, writing, checking.

**Status: early.** Only prereleases, and the shape may still change between them. .NET 10 or later, no dependencies.

```
dotnet add package Iyulab.ReportKit --prerelease
```

## Issues

```csharp
using System.Runtime.CompilerServices;
using Iyulab.ReportKit;

var runner = new IssueRunner(
    IssueSchedule.Weekly(DayOfWeek.Monday, new TimeOnly(6, 0), TimeZoneInfo.FindSystemTimeZoneById("Asia/Seoul")),
    new Folder("reports"),
    async (request, stop) =>
    {
        var period = request.Issue.Period!;                    // 2026-12-14 … 2026-12-20
        var before = await request.PreviousAsync(stop);        // the last report that can be read, or null
        var text = await AskModel($"Report on {period.From} to {period.To}. Last time: {before?.Body}", stop);
        return new Report { Title = "Weekly equipment check", Body = text };
    },
    new IssueOptions { Since = DateTimeOffset.Parse("2026-12-14T00:00:00+09:00") });

using var timer = new PeriodicTimer(TimeSpan.FromMinutes(5));
do
{
    var run = await runner.MakeDueAsync();
    if (run.FailuresInARow >= 3) Console.WriteLine("No report for three weeks");
}
while (await timer.WaitForNextTickAsync());

static Task<string> AskModel(string prompt, CancellationToken stop) => Task.FromResult("…");

/// <summary>Where the documents are kept: here one file for each issue, "20261220T210000Z 2026-W51.md", so that names sort by when it was due.</summary>
sealed class Folder(string path) : IReportStore
{
    public async Task<string?> ReadAsync(string issue, CancellationToken stop) =>
        Files($"* {issue}.md").FirstOrDefault() is { } file ? await File.ReadAllTextAsync(file, stop) : null;

    public async IAsyncEnumerable<string> ReadBeforeAsync(DateTimeOffset dueAt, [EnumeratorCancellation] CancellationToken stop)
    {
        var before = Time(dueAt);
        foreach (var file in Files("*.md").Where(f => string.CompareOrdinal(Path.GetFileName(f)[..before.Length], before) < 0).OrderDescending(StringComparer.Ordinal))
            yield return await File.ReadAllTextAsync(file, stop);
    }

    public async Task WriteAsync(ReportIssue issue, string text, CancellationToken stop)
    {
        var file = Files($"* {issue.Key}.md").FirstOrDefault()
            ?? Path.Combine(Directory.CreateDirectory(path).FullName, $"{Time(issue.DueAt)} {issue.Key}.md");
        await File.WriteAllTextAsync(file + ".new", text, stop);
        File.Move(file + ".new", file, overwrite: true);
    }

    private IEnumerable<string> Files(string pattern) => Directory.Exists(path) ? Directory.EnumerateFiles(path, pattern) : [];
    private static string Time(DateTimeOffset time) => time.UtcDateTime.ToString("yyyyMMdd'T'HHmmss'Z'");
}
```

`MakeDueAsync` can be called as often as you like; with nothing to do it only reads a few documents.

- **An issue that is due is made or recorded.** One that cannot be made is kept as a document with `state: failed` and the reason, so a
  reader sees that it is missing.
- **Missed issues are caught up.** After a stop, the newest `CatchUp` (3) are made, the oldest first. Older ones are recorded as
  failed, with the code `missed`. `Since` is where the report begins: nothing before it exists.
- **A failed issue is tried again** after `RetryAfter` (1 hour), up to `MaxAttempts` (3). When it succeeds the report takes its place.
  `MakeAsync("2026-W51")` makes one now, whatever became of it before — for a button. If that fails, a report that can be read stays, and the
  tries the schedule has left are not used up.
- **One made now stands beside the schedule.** `MakeNowAsync()` makes an issue with a key of its own (`now-20261227T031500Z`) and
  `offSchedule: true` in its document — give it a period when your report needs one. It takes the place of no issue, and none goes on from it. When it fails nothing is kept.
- **The last report is the last one there is.** `PreviousAsync` asks the store, so it finds the issue before a change of the schedule or a
  pause.
- **One failure does not hold back the rest.** `FailuresInARow` counts the newest issues without a report that can be read.

The text is cleaned of a model's reasoning and checked. An empty or cut-off body is a failure; a block that cannot be drawn is shown as
code and makes the report `flawed`. Give the blocks your viewer draws in `Check`:

```csharp
Check = new CheckOptions { Fences = new Dictionary<string, FenceCheck> { ["chart"] = ReportBody.JsonFence() } }
```

**What readers see.** Throw `ReportException("no-data", "No records this week")` to say why an issue could not be made: the words are
kept in the document. The message of any other exception is not; it is in `IssueResult.Error`, for your log.

**Schedules.** An issue is named after the period it covers, not after the day it was made.

| | Due | Covers | Key |
|---|---|---|---|
| `Daily(at, zone)` | every day | the day before | `2026-12-20` |
| `Weekly(day, at, zone)` | that day of the week | the last whole week, Monday to Sunday | `2026-W51` |
| `Monthly(day, at, zone)` | that day, or the last of a shorter month | the month before | `2026-12` |

**A report on how things stand** — the stock, the open orders — covers no period, and made late it would tell of another time:

```csharp
IssueSchedule.Daily(new TimeOnly(8, 0), zone).OfTheMoment()          // key 20261220T230000Z, when it is due; no period
new IssueOptions { Since = since, MakeWithin = TimeSpan.FromMinutes(5) }   // later than that it is recorded as missed
```

With `MakeWithin`, a failed issue is tried again only within that time: set `RetryAfter` shorter.

For anything else implement `IIssueSchedule`: the issues that are due, the newest first. Keys must sort by time as text.

One process at a time should run a report. The runner does not know of others.

## Documents

```csharp
var report = Report.Read(text, out var unread);   // unread: header lines that were not understood
var again = report.Write();

var body = ReportBody.Clean(answer);              // without the reasoning
var problems = ReportBody.Check(body);            // Remake: empty or cut off, ask again
```

Behaviour is the same as in the npm package: both pass the cases in `contract/cases.json`.

## Development

```
dotnet build dotnet/ReportKit.slnx
dotnet run --project dotnet/tests/Iyulab.ReportKit.Tests
```
