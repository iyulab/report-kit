# Changelog

## [Unreleased]

### Fixed

- Reading a long list nested many levels deep took time that grew with the square of its length.

## [0.1.0-preview.1] - 2027-01-01

### Added

- **Issues** — `IssueRunner` makes the issues that are due, catches up on missed ones, tries failed ones again and records what could
  not be made; `IssueSchedule` for daily, weekly and monthly reports, of a period or of the moment (`OfTheMoment`, `MakeWithin`);
  `MakeNowAsync` for one beside the schedule.
- **The document contract** — `Report.Read` and `Report.Write`, `ReportBody.Clean`, `Check` and `DemoteBlocks`.
