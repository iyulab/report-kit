using System.Globalization;

namespace Iyulab.ReportKit;

/// <summary>One issue of a report.</summary>
/// <param name="Key">Unique within the report, and in text order it is in time order.</param>
/// <param name="Period">What it covers. None when it tells how things stand at the time it is made.</param>
/// <param name="DueAt">When it can be made. Its offset is the one the document is dated with.</param>
public sealed record ReportIssue(string Key, ReportPeriod? Period, DateTimeOffset DueAt)
{
    /// <summary>Made by <see cref="IssueRunner.MakeNowAsync"/>, beside the ones the schedule has.</summary>
    public bool OffSchedule { get; init; }

    /// <summary>A name for a moment, to the second: <c>20261220T210000Z</c>.</summary>
    internal static string KeyOf(DateTimeOffset moment) => moment.UtcDateTime.ToString("yyyyMMdd'T'HHmmss'Z'", CultureInfo.InvariantCulture);
}

/// <summary>Which issues a report has.</summary>
public interface IIssueSchedule
{
    /// <summary>The issues due at <paramref name="now"/> or before, the newest first. It may go on without end; the reader stops.</summary>
    IEnumerable<ReportIssue> DueBy(DateTimeOffset now);
}

/// <summary>
/// Issues by the calendar. Each covers the last whole day, week or month before the day it is due, and is named after what it covers:
/// <c>2026-12-20</c>, <c>2026-W51</c>, <c>2026-12</c>. <see cref="OfTheMoment"/> gives issues that cover no period.
/// </summary>
public sealed class IssueSchedule : IIssueSchedule
{
    private readonly Func<DateOnly, DateOnly> _lastDue;
    private readonly Func<DateOnly, (string Key, DateOnly From, DateOnly To)> _covered;
    private readonly TimeOnly _at;
    private readonly TimeZoneInfo _zone;
    private bool _ofTheMoment;

    private IssueSchedule(TimeOnly at, TimeZoneInfo zone, Func<DateOnly, DateOnly> lastDue, Func<DateOnly, (string, DateOnly, DateOnly)> covered)
    {
        ArgumentNullException.ThrowIfNull(zone);
        (_at, _zone, _lastDue, _covered) = (at, zone, lastDue, covered);
    }

    /// <summary>Every day, about the day before.</summary>
    public static IssueSchedule Daily(TimeOnly at, TimeZoneInfo zone) =>
        new(at, zone, day => day, day => (Iso(day.AddDays(-1)), day.AddDays(-1), day.AddDays(-1)));

    /// <summary>Every week on <paramref name="day"/>, about the last week from Monday to Sunday that is over by then.</summary>
    public static IssueSchedule Weekly(DayOfWeek day, TimeOnly at, TimeZoneInfo zone) =>
        new(at, zone, today => today.AddDays(-((today.DayOfWeek - day + 7) % 7)), due =>
        {
            var monday = due.AddDays(-(((int)due.DayOfWeek + 6) % 7) - 7);
            var date = monday.ToDateTime(TimeOnly.MinValue);
            return (string.Create(CultureInfo.InvariantCulture, $"{ISOWeek.GetYear(date):0000}-W{ISOWeek.GetWeekOfYear(date):00}"), monday, monday.AddDays(6));
        });

    /// <summary>Every month on <paramref name="day"/> — on the last day in a month that is shorter — about the month before.</summary>
    public static IssueSchedule Monthly(int day, TimeOnly at, TimeZoneInfo zone)
    {
        ArgumentOutOfRangeException.ThrowIfLessThan(day, 1);
        ArgumentOutOfRangeException.ThrowIfGreaterThan(day, 31);
        DateOnly DueIn(DateOnly month) => new(month.Year, month.Month, Math.Min(day, DateTime.DaysInMonth(month.Year, month.Month)));
        return new(at, zone, today => DueIn(today) <= today ? DueIn(today) : DueIn(today.AddMonths(-1)), due =>
        {
            var first = new DateOnly(due.Year, due.Month, 1).AddMonths(-1);
            return (first.ToString("yyyy-MM", CultureInfo.InvariantCulture), first, first.AddMonths(1).AddDays(-1));
        });
    }

    /// <summary>
    /// The same times, for a report on how things stand when it is made: an issue has no period and is named after when it is due,
    /// <c>20261220T210000Z</c>. Give <see cref="IssueOptions.MakeWithin"/> with it — made late, it would tell of another time.
    /// </summary>
    public IssueSchedule OfTheMoment() => new(_at, _zone, _lastDue, _covered) { _ofTheMoment = true };

    /// <inheritdoc />
    public IEnumerable<ReportIssue> DueBy(DateTimeOffset now)
    {
        // The day after, for an hour that the clock skipped or repeated around midnight.
        var day = DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(now, _zone).DateTime).AddDays(1);
        while (day.Year > 1)
        {
            var due = _lastDue(day);
            var local = due.ToDateTime(_at);
            // An hour the clock skips takes the offset from before: due as much later as was skipped. A repeated one is due once.
            var dueAt = new DateTimeOffset(local, _zone.GetUtcOffset(local));
            if (dueAt <= now && _ofTheMoment) yield return new(ReportIssue.KeyOf(dueAt), null, dueAt);
            else if (dueAt <= now)
            {
                var (key, from, to) = _covered(due);
                yield return new(key, new(Iso(from), Iso(to)), dueAt);
            }

            day = due.AddDays(-1);
        }
    }

    private static string Iso(DateOnly day) => day.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
}
