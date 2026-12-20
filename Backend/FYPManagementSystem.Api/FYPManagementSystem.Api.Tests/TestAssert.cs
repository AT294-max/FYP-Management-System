namespace FYPManagementSystem.Api.Tests;

public static class TestAssert
{
    public static void True(bool condition, string? message = null)
    {
        if (!condition) throw new InvalidOperationException(message ?? "Expected condition to be true.");
    }

    public static void False(bool condition, string? message = null)
    {
        if (condition) throw new InvalidOperationException(message ?? "Expected condition to be false.");
    }

    public static void Equal<T>(T expected, T actual, string? message = null)
    {
        if (!EqualityComparer<T>.Default.Equals(expected, actual))
        {
            throw new InvalidOperationException(message ?? $"Expected '{expected}' but got '{actual}'.");
        }
    }

    public static void SequenceEqual<T>(IEnumerable<T> expected, IEnumerable<T> actual, string? message = null)
    {
        if (!expected.SequenceEqual(actual))
        {
            throw new InvalidOperationException(message ?? "Sequence mismatch.");
        }
    }

    public static void NotNull(object? value, string? message = null)
    {
        if (value is null) throw new InvalidOperationException(message ?? "Expected non-null value.");
    }

    public static void Null(object? value, string? message = null)
    {
        if (value is not null) throw new InvalidOperationException(message ?? "Expected null value.");
    }

    public static void Empty<T>(IEnumerable<T> items, string? message = null)
    {
        if (items.Any()) throw new InvalidOperationException(message ?? "Expected empty collection.");
    }

    public static void NotEmpty<T>(IEnumerable<T> items, string? message = null)
    {
        if (!items.Any()) throw new InvalidOperationException(message ?? "Expected non-empty collection.");
    }

    public static void Contains(string substring, string actual, StringComparison comparison = StringComparison.Ordinal)
    {
        if (!actual.Contains(substring, comparison))
        {
            throw new InvalidOperationException($"Expected '{actual}' to contain '{substring}'.");
        }
    }

    public static T IsType<T>(object? value)
    {
        if (value is T typed) return typed;
        throw new InvalidOperationException($"Expected type {typeof(T).Name}, got {value?.GetType().Name ?? "null"}.");
    }

    public static T IsCreated<T>(Microsoft.AspNetCore.Mvc.IActionResult? actionResult)
    {
        if (actionResult is Microsoft.AspNetCore.Mvc.ObjectResult obj &&
            (obj.StatusCode is null or 201) &&
            obj.Value is T typed)
        {
            return typed;
        }
        throw new InvalidOperationException($"Expected 201 Created<{typeof(T).Name}>, got {actionResult?.GetType().Name ?? "null"}.");
    }
}
