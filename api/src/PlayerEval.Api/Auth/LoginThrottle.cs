using System.Collections.Concurrent;

namespace PlayerEval.Api.Auth;

/// <summary>
/// Locks a username after too many failed sign-ins in a row. It counts names that don't exist the
/// same way as real ones, so a lockout never tells anyone which accounts exist. The rate limiter
/// covers one address trying many names. This covers many addresses trying one name.
/// </summary>
public sealed class LoginThrottle(TimeProvider clock, IConfiguration config)
{
    private readonly int _maxFailures = config.GetValue("Auth:MaxFailedLoginsPerAccount", 5);
    private readonly TimeSpan _lockout = TimeSpan.FromMinutes(config.GetValue("Auth:AccountLockoutMinutes", 15));
    private readonly ConcurrentDictionary<string, Entry> _entries = new(StringComparer.OrdinalIgnoreCase);

    private sealed record Entry(int Failures, DateTimeOffset LastFailure);

    /// <summary>Minutes left on a lockout, or null when the name may try to sign in.</summary>
    public int? MinutesLocked(string username)
    {
        if (!_entries.TryGetValue(username, out var e) || e.Failures < _maxFailures) return null;
        var left = e.LastFailure + _lockout - clock.GetUtcNow();
        if (left <= TimeSpan.Zero)
        {
            _entries.TryRemove(username, out _);
            return null;
        }
        return (int)Math.Ceiling(left.TotalMinutes);
    }

    public void Failed(string username)
    {
        var now = clock.GetUtcNow();
        _entries.AddOrUpdate(username,
            _ => new Entry(1, now),
            (_, e) => now - e.LastFailure > _lockout ? new Entry(1, now) : new Entry(e.Failures + 1, now));
        // Keep memory bounded if someone sprays random names.
        if (_entries.Count > 10_000)
            foreach (var (key, e) in _entries)
                if (now - e.LastFailure > _lockout) _entries.TryRemove(key, out _);
    }

    public void Succeeded(string username) => _entries.TryRemove(username, out _);
}
