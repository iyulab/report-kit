// A runner of its own keeps the project free of packages: a test is a name and an action, and one that throws has failed.
using Iyulab.ReportKit.Tests;

var failed = 0;
var count = 0;
foreach (var (name, run) in ContractTests.All().Concat(IssueTests.All()))
{
    count++;
    try
    {
        await run();
    }
#pragma warning disable CA1031
    catch (Exception e)
#pragma warning restore CA1031
    {
        failed++;
        Console.WriteLine($"FAIL {name}\n     {e.Message}");
    }
}

Console.WriteLine($"{count - failed} passed, {failed} failed");
return failed == 0 && count > 0 ? 0 : 1;
