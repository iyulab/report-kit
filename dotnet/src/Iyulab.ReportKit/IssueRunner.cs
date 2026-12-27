using System.Globalization;

namespace Iyulab.ReportKit;

/// <summary>Where the documents of one report are kept.</summary>
public interface IReportStore
{
    /// <summary>The document of an issue, or nothing when there is none.</summary>
    Task<string?> ReadAsync(string issue, CancellationToken cancellationToken);

    /// <summary>
    /// The documents of the issues that were due before <paramref name="dueAt"/>, the one due last first. All that are kept, also from a
    /// schedule the report no longer has. It is read only as far as needed.
    /// </summary>
    IAsyncEnumerable<string> ReadBeforeAsync(DateTimeOffset dueAt, CancellationToken cancellationToken);

    /// <summary>
    /// Keeps the document of an issue in place of the one that was there, with <see cref="ReportIssue.DueAt"/> to find it by. Write it whole
    /// or not at all.
    /// </summary>
    Task WriteAsync(ReportIssue issue, string text, CancellationToken cancellationToken);
}

/// <summary>Makes a report. Title, sources, problems, fields and body are the app's; the issue, its period and the time are set for it.</summary>
/// <remarks>Throw <see cref="ReportException"/> to say why it cannot be made.</remarks>
public delegate Task<Report> MakeReport(IssueRequest request, CancellationToken cancellationToken);

/// <summary>Why a report could not be made, in words its readers may see.</summary>
public sealed class ReportException : Exception
{
    /// <param name="code">For programs.</param>
    /// <param name="message">Kept in the document of the failed issue.</param>
    /// <param name="innerException">Not kept.</param>
    public ReportException(string code, string message, Exception? innerException = null) : base(message, innerException) => Code = code;

    /// <summary>For programs.</summary>
    public string Code { get; }
}

/// <summary>An issue to make.</summary>
public sealed class IssueRequest
{
    private readonly Func<CancellationToken, Task<Report?>> _previous;

    internal IssueRequest(ReportIssue issue, int attempt, Func<CancellationToken, Task<Report?>> previous) =>
        (Issue, Attempt, _previous) = (issue, attempt, previous);

    /// <summary>What to make.</summary>
    public ReportIssue Issue { get; }

    /// <summary>1 the first time. Tries by hand that failed are not counted.</summary>
    public int Attempt { get; }

    /// <summary>
    /// The last issue before this one that can be read, as something to go on from. Failed ones and ones off the schedule are passed over;
    /// ones from before the schedule was changed are not.
    /// </summary>
    public Task<Report?> PreviousAsync(CancellationToken cancellationToken = default) => _previous(cancellationToken);
}

/// <summary>How an <see cref="IssueRunner"/> works.</summary>
public sealed record IssueOptions
{
    /// <summary>Issues due before this do not exist. Usually the time the report was set up.</summary>
    public required DateTimeOffset Since { get; init; }

    /// <summary>How many of the newest due issues are made when they are missing. Older ones are recorded as failed, with the code <c>missed</c>.</summary>
    public int CatchUp { get; init; } = 3;

    /// <summary>
    /// How long after it is due an issue may still be made. Later it is recorded as <c>missed</c>, and a failed one is not tried again. For
    /// a report on how things stand, which would tell of another time. Without it an issue can be made at any time.
    /// </summary>
    public TimeSpan? MakeWithin { get; init; }

    /// <summary>How often <see cref="IssueRunner.MakeDueAsync"/> tries to make one issue.</summary>
    public int MaxAttempts { get; init; } = 3;

    /// <summary>How long it waits before it tries a failed issue again.</summary>
    public TimeSpan RetryAfter { get; init; } = TimeSpan.FromHours(1);

    /// <summary>What the body is checked for.</summary>
    public CheckOptions Check { get; init; } = new();

    /// <summary>The clock.</summary>
    public TimeProvider Time { get; init; } = TimeProvider.System;
}

/// <summary>What came of one issue.</summary>
/// <param name="Issue">The issue.</param>
/// <param name="Report">What was made. Failed when it could not be.</param>
/// <param name="Kept">The report is in the store. A failed one is not when the store refused it, when a report that can be read is there already, or off the schedule.</param>
/// <param name="Error">What was thrown. It is not in the document: it may hold what readers should not see.</param>
public sealed record IssueResult(ReportIssue Issue, Report Report, bool Kept, Exception? Error = null);

/// <summary>What came of a run.</summary>
/// <param name="Results">The issues that were made, tried or recorded as missed, the oldest first.</param>
/// <param name="FailuresInARow">How many of the newest due issues have no report that can be read, up to the first that does.</param>
public sealed record IssueRun(IReadOnlyList<IssueResult> Results, int FailuresInARow);

/// <summary>
/// Keeps the issues of one report: every issue that is due is made or recorded as failed, never skipped in silence. Call
/// <see cref="MakeDueAsync"/> from a timer, as often as you like. It does not know of other processes — let one of them run it.
/// </summary>
#pragma warning disable CA1001 // a semaphore whose wait handle is never asked for holds nothing to dispose of
public sealed class IssueRunner
#pragma warning restore CA1001
{
    private const string Attempts = "attempts";
    private const string OffSchedule = "offSchedule";

    private readonly IIssueSchedule _schedule;
    private readonly IReportStore _store;
    private readonly MakeReport _make;
    private readonly IssueOptions _options;
    private readonly SemaphoreSlim _one = new(1, 1);

    /// <summary>A runner for one report.</summary>
    public IssueRunner(IIssueSchedule schedule, IReportStore store, MakeReport make, IssueOptions options)
    {
        ArgumentNullException.ThrowIfNull(schedule);
        ArgumentNullException.ThrowIfNull(store);
        ArgumentNullException.ThrowIfNull(make);
        ArgumentNullException.ThrowIfNull(options);
        ArgumentOutOfRangeException.ThrowIfLessThan(options.CatchUp, 1);
        ArgumentOutOfRangeException.ThrowIfLessThan(options.MaxAttempts, 1);
        if (options.MakeWithin is { } within) ArgumentOutOfRangeException.ThrowIfLessThan(within, TimeSpan.Zero, "options.MakeWithin");
        (_schedule, _store, _make, _options) = (schedule, store, make, options);
    }

    /// <summary>Makes the due issues that are missing and tries failed ones again. One that fails does not hold back the rest.</summary>
    public async Task<IssueRun> MakeDueAsync(CancellationToken cancellationToken = default)
    {
        await _one.WaitAsync(cancellationToken).ConfigureAwait(false);
        try
        {
            var now = _options.Time.GetUtcNow();
            var toMake = new Stack<(ReportIssue Issue, Report? Kept, bool Missed)>();
            var newest = 0;
            foreach (var issue in Due(now))
            {
                var kept = await ReadAsync(issue.Key, cancellationToken).ConfigureAwait(false);
                if (newest++ >= _options.CatchUp)
                {
                    // Earlier runs saw to what is older than an issue that has a document.
                    if (kept is not null) break;
                    toMake.Push((issue, null, true));
                }
                else if (kept is null || (kept.State == ReportState.Failed && MayRetry(kept, now))) toMake.Push((issue, kept, false));
            }

            var results = new List<IssueResult>();
            while (toMake.TryPop(out var next))
            {
                cancellationToken.ThrowIfCancellationRequested();
                // Asked again here: the ones before it may have taken long.
                var late = _options.MakeWithin is { } within && _options.Time.GetUtcNow() - next.Issue.DueAt > within;
                if (late && next.Kept is not null) continue;
                results.Add(next.Missed || late
                    ? await KeepAsync(next.Issue, Failed(next.Issue, [new("missed", "The issue was not made when it was due")], 0), null, cancellationToken).ConfigureAwait(false)
                    : await MakeAsync(next.Issue, next.Kept, false, cancellationToken).ConfigureAwait(false));
            }

            return new(results, await FailuresAsync(now, cancellationToken).ConfigureAwait(false));
        }
        finally
        {
            _one.Release();
        }
    }

    /// <summary>
    /// Makes one issue now, whatever became of it before — for a button. When it fails, a report that can be read stays, and
    /// <see cref="MakeDueAsync"/> has as many tries left as before.
    /// </summary>
    /// <exception cref="ArgumentException">No issue that is due has this key.</exception>
    public async Task<IssueResult> MakeAsync(string issue, CancellationToken cancellationToken = default)
    {
        var due = Due(_options.Time.GetUtcNow()).FirstOrDefault(i => i.Key == issue)
            ?? throw new ArgumentException($"No issue \"{issue}\" is due", nameof(issue));
        await _one.WaitAsync(cancellationToken).ConfigureAwait(false);
        try
        {
            return await MakeAsync(due, await ReadAsync(issue, cancellationToken).ConfigureAwait(false), true, cancellationToken).ConfigureAwait(false);
        }
        finally
        {
            _one.Release();
        }
    }

    /// <summary>
    /// Makes one issue now, beside the ones of the schedule — for «now, once». It takes the place of none, and no later issue goes on from it.
    /// Its document says <c>offSchedule: true</c>. When it fails nothing is kept: the result says why.
    /// </summary>
    /// <param name="period">What it covers, when it covers a period.</param>
    /// <param name="cancellationToken">Stops it; nothing is kept.</param>
    public async Task<IssueResult> MakeNowAsync(ReportPeriod? period = null, CancellationToken cancellationToken = default)
    {
        await _one.WaitAsync(cancellationToken).ConfigureAwait(false);
        try
        {
            var now = _options.Time.GetUtcNow();
            // Dated with the offset the last issue had; a report without one yet is dated in UTC.
            if (_schedule.DueBy(now).FirstOrDefault() is { } last) now = now.ToOffset(last.DueAt.Offset);
            var first = $"now-{ReportIssue.KeyOf(now)}";
            var key = first;
            for (var n = 2; await _store.ReadAsync(key, cancellationToken).ConfigureAwait(false) is not null; n++) key = string.Create(CultureInfo.InvariantCulture, $"{first}-{n}");
            return await MakeAsync(new(key, period, now) { OffSchedule = true }, null, true, cancellationToken).ConfigureAwait(false);
        }
        finally
        {
            _one.Release();
        }
    }

    private IEnumerable<ReportIssue> Due(DateTimeOffset now) => _schedule.DueBy(now).TakeWhile(i => i.DueAt >= _options.Since);

    private async Task<Report?> ReadAsync(string issue, CancellationToken cancellationToken) =>
        await _store.ReadAsync(issue, cancellationToken).ConfigureAwait(false) is { } text ? Report.Read(text) : null;

    private bool MayRetry(Report failed, DateTimeOffset now) => AttemptsOf(failed) < _options.MaxAttempts
        && (!DateTimeOffset.TryParse(failed.Made, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var made) || now - made >= _options.RetryAfter);

    private static int AttemptsOf(Report report) =>
        report.Extra.TryGetValue(Attempts, out var value) && int.TryParse(value.ToString(), NumberStyles.None, CultureInfo.InvariantCulture, out var n) ? n : 1;

    private async Task<IssueResult> MakeAsync(ReportIssue issue, Report? kept, bool byHand, CancellationToken cancellationToken)
    {
        var before = kept is { State: ReportState.Failed } ? AttemptsOf(kept) : 0;
        var attempt = before + 1;
        // A try by hand must not use up what the schedule has left.
        var counted = byHand ? before : attempt;
        Report report;
        Exception? error = null;
        try
        {
            var request = new IssueRequest(issue, attempt, token => PreviousAsync(issue, token));
            report = Finish(issue, await _make(request, cancellationToken).ConfigureAwait(false), counted);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
#pragma warning disable CA1031 // whatever went wrong, the issue is recorded and the others are made
        catch (Exception e)
#pragma warning restore CA1031
        {
            error = e;
            report = Failed(issue, [e is ReportException known ? new(known.Code, known.Message) : new("error", "The report could not be made")], counted);
        }

        return report.State == ReportState.Failed && (issue.OffSchedule || (kept is not null && kept.State != ReportState.Failed))
            ? new(issue, report, false, error)
            : await KeepAsync(issue, report, error, cancellationToken).ConfigureAwait(false);
    }

    private async Task<IssueResult> KeepAsync(ReportIssue issue, Report report, Exception? error, CancellationToken cancellationToken)
    {
        try
        {
            await _store.WriteAsync(issue, report.Write(), cancellationToken).ConfigureAwait(false);
            return new(issue, report, true, error);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
#pragma warning disable CA1031 // the next run finds it missing and tries again
        catch (Exception e)
#pragma warning restore CA1031
        {
            return new(issue, report, false, error is null ? e : new AggregateException(error, e));
        }
    }

    /// <summary>Cleans and checks what was made, and sets what belongs to the issue.</summary>
    private Report Finish(ReportIssue issue, Report made, int attempts)
    {
        var body = ReportBody.Clean(made.Body);
        var found = made.State == ReportState.Failed ? [] : ReportBody.Check(body, _options.Check);
        IReadOnlyList<ReportProblem> problems = [.. made.Problems, .. found];
        if (made.State == ReportState.Failed || found.Any(p => p.Remake)) return Failed(issue, problems, attempts);
        return Dated(issue, made with
        {
            State = problems.Count > 0 ? ReportState.Flawed : made.State,
            Problems = problems,
            Body = ReportBody.DemoteBlocks(body, _options.Check.Fences),
        });
    }

    private Report Failed(ReportIssue issue, IReadOnlyList<ReportProblem> problems, int attempts) => Dated(issue, new Report
    {
        State = ReportState.Failed,
        Problems = problems,
        Extra = new Dictionary<string, System.Text.Json.Nodes.JsonNode> { [Attempts] = attempts.ToString(CultureInfo.InvariantCulture) },
    });

    private Report Dated(ReportIssue issue, Report report) => report with
    {
        Issue = issue.Key,
        Period = issue.Period,
        Extra = issue.OffSchedule ? new Dictionary<string, System.Text.Json.Nodes.JsonNode>(report.Extra) { [OffSchedule] = true } : report.Extra,
        Made = _options.Time.GetUtcNow().ToOffset(issue.DueAt.Offset).ToString("yyyy-MM-dd'T'HH:mm:sszzz", CultureInfo.InvariantCulture),
    };

    private async Task<Report?> PreviousAsync(ReportIssue issue, CancellationToken cancellationToken)
    {
        await foreach (var text in _store.ReadBeforeAsync(issue.DueAt, cancellationToken).ConfigureAwait(false))
        {
            if (Report.Read(text) is { } report && report.State != ReportState.Failed && !report.Extra.ContainsKey(OffSchedule)) return report;
        }

        return null;
    }

    private async Task<int> FailuresAsync(DateTimeOffset now, CancellationToken cancellationToken)
    {
        var failures = 0;
        foreach (var issue in Due(now))
        {
            if (await ReadAsync(issue.Key, cancellationToken).ConfigureAwait(false) is { } report && report.State != ReportState.Failed) break;
            failures++;
        }

        return failures;
    }
}
