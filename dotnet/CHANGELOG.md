# Changelog

## [Unreleased]

### Added

- **Issues** — `IssueRunner` makes the issues that are due, catches up on missed ones, tries failed ones again and records what could
  not be made; `IssueSchedule` for daily, weekly and monthly reports, of a period or of the moment (`OfTheMoment`, `MakeWithin`);
  `MakeNowAsync` for one beside the schedule.
- **The document contract** — `Report.Read` and `Report.Write`, `ReportBody.Clean`, `Check` and `DemoteBlocks`.
