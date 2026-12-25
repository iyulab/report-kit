namespace Iyulab.ReportKit.Tests;

internal static class Expect
{
    internal static void Equal<T>(T expected, T actual, string what = "value")
    {
        if (!EqualityComparer<T>.Default.Equals(expected, actual)) throw new InvalidOperationException($"{what}: expected <{expected}>, got <{actual}>");
    }

    internal static void True(bool condition, string what)
    {
        if (!condition) throw new InvalidOperationException(what);
    }

    internal static void Throws<T>(Action run) where T : Exception
    {
        try
        {
            run();
        }
        catch (T)
        {
            return;
        }

        throw new InvalidOperationException($"expected {typeof(T).Name}");
    }
}
