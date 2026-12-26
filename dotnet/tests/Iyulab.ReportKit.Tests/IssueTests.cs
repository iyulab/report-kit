namespace Iyulab.ReportKit.Tests;

internal static class IssueTests
{
    private static readonly TimeZoneInfo Seoul = TimeZoneInfo.FindSystemTimeZoneById("Asia/Seoul");
    private static readonly TimeOnly Six = new(6, 0);
    private const string Text = "# Report\n\nEverything that was looked at this week is in order, and nothing waits.";

    private static DateTimeOffset At(string text) => DateTimeOffset.Parse(text, System.Globalization.CultureInfo.InvariantCulture);

    private sealed class Clock(DateTimeOffset now) : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = now;
        public override DateTimeOffset GetUtcNow() => Now.ToUniversalTime();
    }

    private sealed class Store : Dictionary<string, string>, IReportStore
    {
        public string? Refuses { get; set; }
        public int Reads { get; set; }

        public Task<string?> ReadAsync(string issue, CancellationToken cancellationToken)
        {
            Reads++;
            return Task.FromResult(this.GetValueOrDefault(issue));
        }

        public Task WriteAsync(string issue, string text, CancellationToken cancellationToken)
        {
            if (issue == Refuses) throw new IOException("full");
            this[issue] = text;
            return Task.CompletedTask;
        }

        public Report Of(string issue) => Report.Read(this[issue]);
    }

    /// <summary>A daily report since the 10th, on the morning of the 14th: four issues are due, about the 10th to the 13th.</summary>
    private sealed class Setup
    {
        public Clock Clock { get; } = new(At("2026-12-14T07:00:00+09:00"));
        public Store Store { get; } = [];
        public List<string> Made { get; } = [];
        public Func<IssueRequest, Report> Make { get; set; } = _ => new() { Body = Text };

        public IssueRunner Runner(Func<IssueOptions, IssueOptions>? change = null)
        {
            IssueOptions options = new() { Since = At("2026-12-10T12:00:00+09:00"), CatchUp = 10, Time = Clock };
            return new(IssueSchedule.Daily(Six, Seoul), Store, (request, _) =>
            {
                Made.Add(request.Issue.Key);
                return Task.FromResult(Make(request));
            }, change?.Invoke(options) ?? options);
        }
    }

    private static ReportIssue First(IssueSchedule schedule, string now) => schedule.DueBy(At(now)).First();

    internal static IEnumerable<(string, Func<Task>)> All() =>
    [
        ("a week is named after what it covers", () =>
        {
            var weekly = IssueSchedule.Weekly(DayOfWeek.Monday, Six, Seoul);
            Expect.Equal(new("2026-W51", new("2026-12-14", "2026-12-20"), At("2026-12-21T06:00:00+09:00")), First(weekly, "2026-12-21T06:00:00+09:00"));
            Expect.Equal("2026-W50", First(weekly, "2026-12-21T05:59:59+09:00").Key);
            // The week of New Year belongs to the year that has most of it.
            Expect.Equal(new ReportPeriod("2026-12-28", "2027-01-03"), First(weekly, "2027-01-04T06:00:00+09:00").Period);
            Expect.Equal("2026-W53", First(weekly, "2027-01-04T06:00:00+09:00").Key);
            Expect.Equal("2026-W50", First(IssueSchedule.Weekly(DayOfWeek.Sunday, Six, Seoul), "2026-12-20T06:00:00+09:00").Key);
            return Task.CompletedTask;
        }),
        ("a month that is too short is due on its last day", () =>
        {
            var monthly = IssueSchedule.Monthly(31, Six, Seoul);
            Expect.Equal(new("2027-01", new("2027-01-01", "2027-01-31"), At("2027-02-28T06:00:00+09:00")), First(monthly, "2027-03-01T00:00:00+09:00"));
            Expect.Equal("2027-02,2027-01,2026-12,2026-11", string.Join(',', monthly.DueBy(At("2027-03-31T06:00:00+09:00")).Take(4).Select(i => i.Key)));
            return Task.CompletedTask;
        }),
        ("an hour the clock skips or repeats", () =>
        {
            var daily = IssueSchedule.Daily(new(2, 30), TimeZoneInfo.FindSystemTimeZoneById("America/New_York"));
            Expect.Equal(At("2026-03-08T07:30:00Z"), First(daily, "2026-03-08T07:30:00Z").DueAt);
            var fall = IssueSchedule.Daily(new(1, 30), TimeZoneInfo.FindSystemTimeZoneById("America/New_York"));
            var keys = fall.DueBy(At("2026-11-03T00:00:00Z")).Take(4).Select(i => i.Key).ToList();
            Expect.Equal(4, keys.Distinct().Count());
            // Midnight is skipped there: the day still has its issue, and only one.
            var midnight = IssueSchedule.Daily(TimeOnly.MinValue, TimeZoneInfo.FindSystemTimeZoneById("America/Santiago"));
            var days = midnight.DueBy(At("2026-09-08T12:00:00Z")).Take(5).Select(i => i.Key).ToList();
            Expect.Equal("2026-09-07,2026-09-06,2026-09-05,2026-09-04,2026-09-03", string.Join(',', days));
            return Task.CompletedTask;
        }),
        ("missed issues are made, the oldest first, and only once", async () =>
        {
            var it = new Setup();
            var run = await it.Runner().MakeDueAsync();
            Expect.Equal("2026-12-10,2026-12-11,2026-12-12,2026-12-13", string.Join(',', it.Made));
            Expect.Equal(0, run.FailuresInARow);
            var report = it.Store.Of("2026-12-13");
            Expect.Equal(new ReportPeriod("2026-12-13", "2026-12-13"), report.Period);
            Expect.Equal("2026-12-14T07:00:00+09:00", report.Made);
            Expect.Equal(ReportState.Ready, report.State);
            Expect.Equal(0, (await it.Runner().MakeDueAsync()).Results.Count);
            Expect.Equal(4, it.Made.Count);
        }),
        ("what is too old to be made is recorded as missed", async () =>
        {
            var it = new Setup();
            var run = await it.Runner(o => o with { CatchUp = 1 }).MakeDueAsync();
            Expect.Equal("2026-12-13", string.Join(',', it.Made));
            Expect.Equal(4, run.Results.Count);
            Expect.Equal("missed", it.Store.Of("2026-12-10").Problems.Single().Code);
            Expect.Equal(ReportState.Failed, it.Store.Of("2026-12-12").State);
            it.Store.Reads = 0;
            await it.Runner(o => o with { CatchUp = 1 }).MakeDueAsync();
            Expect.Equal(3, it.Store.Reads, "reads when nothing is to be done");
        }),
        ("one failure is recorded and does not hold back the rest", async () =>
        {
            var it = new Setup { Make = r => r.Issue.Key == "2026-12-11" ? throw new InvalidOperationException("password=1234") : new() { Body = Text } };
            var run = await it.Runner().MakeDueAsync();
            Expect.Equal(4, it.Made.Count);
            var failed = it.Store.Of("2026-12-11");
            Expect.Equal(ReportState.Failed, failed.State);
            Expect.Equal("error", failed.Problems.Single().Code);
            Expect.True(!it.Store["2026-12-11"].Contains("1234", StringComparison.Ordinal), "the message of an exception is not for readers");
            Expect.Equal("password=1234", run.Results[1].Error?.Message);
            Expect.Equal(0, run.FailuresInARow);
        }),
        ("a failed issue is tried again after a while, and not for ever", async () =>
        {
            var it = new Setup { Make = _ => throw new ReportException("no-data", "No records") };
            var runner = it.Runner(o => o with { Since = At("2026-12-14T00:00:00+09:00") });
            Expect.Equal(1, (await runner.MakeDueAsync()).FailuresInARow);
            Expect.Equal(new ReportProblem("no-data", "No records"), it.Store.Of("2026-12-13").Problems.Single());
            await runner.MakeDueAsync();
            Expect.Equal(1, it.Made.Count, "tries at once");
            for (var i = 0; i < 5; i++)
            {
                it.Clock.Now += TimeSpan.FromHours(1);
                await runner.MakeDueAsync();
            }

            Expect.Equal(3, it.Made.Count, "tries");
            it.Make = r => new() { Body = $"{Text} Attempt {r.Attempt}." };
            var result = await runner.MakeAsync("2026-12-13");
            Expect.True(result.Kept && result.Error is null, "made by hand");
            Expect.True(it.Store.Of("2026-12-13") is { State: ReportState.Ready, Problems.Count: 0, Extra.Count: 0 }, "nothing of the failure is left");
            Expect.True(it.Store["2026-12-13"].EndsWith("Attempt 4.", StringComparison.Ordinal), "the attempt is told");
        }),
        ("a failure does not take the place of a report", async () =>
        {
            var it = new Setup();
            await it.Runner().MakeDueAsync();
            it.Make = _ => throw new ReportException("no-data", "No records");
            var result = await it.Runner().MakeAsync("2026-12-13");
            Expect.True(!result.Kept && result.Report.State == ReportState.Failed, "told");
            Expect.Equal(ReportState.Ready, it.Store.Of("2026-12-13").State);
        }),
        ("a failure by hand does not use up the tries of the schedule", async () =>
        {
            var it = new Setup { Make = _ => throw new ReportException("no-data", "No records") };
            var runner = it.Runner(o => o with { Since = At("2026-12-14T00:00:00+09:00") });
            for (var i = 0; i < 5; i++) await runner.MakeAsync("2026-12-13");
            Expect.Equal("0", it.Store.Of("2026-12-13").Extra["attempts"].ToString());
            it.Make = _ => new() { Body = Text };
            it.Clock.Now += TimeSpan.FromHours(1);
            await runner.MakeDueAsync();
            Expect.Equal(ReportState.Ready, it.Store.Of("2026-12-13").State);
        }),
        ("the previous report passes over failed ones", async () =>
        {
            string? previous = null;
            var it = new Setup();
            var runner = new IssueRunner(IssueSchedule.Daily(Six, Seoul), it.Store, async (request, token) =>
            {
                if (request.Issue.Key is "2026-12-11" or "2026-12-12") throw new ReportException("no-data", "No records");
                previous = (await request.PreviousAsync(token))?.Issue;
                return new() { Body = Text };
            }, new() { Since = At("2026-12-10T12:00:00+09:00"), CatchUp = 10, Time = it.Clock });
            await runner.MakeDueAsync();
            Expect.Equal("2026-12-10", previous);
        }),
        ("an answer that was cut off is a failure, a block that cannot be drawn is a flaw", async () =>
        {
            var it = new Setup { Make = r => new() { Body = r.Issue.Key == "2026-12-12" ? $"{Text}\n```js\nlet a" : $"<think>hm</think>{Text}\n\n```figure\n{{a}}\n```" } };
            var run = await it.Runner(o => o with { Check = new() { Fences = new Dictionary<string, FenceCheck> { ["figure"] = ReportBody.JsonFence() } } }).MakeDueAsync();
            Expect.Equal("open-fence", it.Store.Of("2026-12-12").Problems.Single().Code);
            Expect.Equal("", it.Store.Of("2026-12-12").Body);
            var flawed = it.Store.Of("2026-12-13");
            Expect.Equal(ReportState.Flawed, flawed.State);
            Expect.True(flawed.Body.StartsWith("# Report", StringComparison.Ordinal) && flawed.Body.Contains("```json", StringComparison.Ordinal), flawed.Body);
            Expect.Equal(0, run.FailuresInARow, "a flawed report can be read");
        }),
        ("failures in a row are counted from the newest", async () =>
        {
            var it = new Setup { Make = r => r.Issue.Key == "2026-12-11" ? new() { Body = Text } : new() { Body = "no" } };
            Expect.Equal(2, (await it.Runner().MakeDueAsync()).FailuresInARow);
        }),
        ("a store that refuses one issue does not hold back the rest", async () =>
        {
            var it = new Setup();
            it.Store.Refuses = "2026-12-11";
            var run = await it.Runner().MakeDueAsync();
            Expect.True(run.Results[1] is { Kept: false, Error: IOException } && it.Store.Count == 3, "told, and the others are kept");
            it.Store.Refuses = null;
            Expect.Equal("2026-12-11", (await it.Runner().MakeDueAsync()).Results.Single().Issue.Key);
        }),
        ("stopping records nothing", async () =>
        {
            using var stop = new CancellationTokenSource();
            var it = new Setup { Make = r => { stop.Cancel(); stop.Token.ThrowIfCancellationRequested(); return new(); } };
            try
            {
                await it.Runner().MakeDueAsync(stop.Token);
                throw new InvalidOperationException("went on");
            }
            catch (OperationCanceledException)
            {
                Expect.Equal(0, it.Store.Count);
            }
        }),
        ("an issue that is not due cannot be made", async () =>
        {
            try
            {
                await new Setup().Runner().MakeAsync("2026-12-14");
            }
            catch (ArgumentException)
            {
                return;
            }

            throw new InvalidOperationException("was made");
        }),
    ];
}
