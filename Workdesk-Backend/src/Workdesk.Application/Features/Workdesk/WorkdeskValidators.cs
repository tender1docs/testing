using System.Text.Json.Nodes;
using FluentValidation;

namespace Workdesk.Application.Features.Workdesk;

/// <summary>
/// Server-side guards at the trust boundary for the desk's otherwise-opaque JSON documents. The browser
/// is NOT the only integrity authority any more: a negative amount, a garbage date, or a 28 MB narration
/// is rejected here with a 400 even if a buggy or hostile client sends it. These are deliberately narrow
/// shape/range checks on the few fields that carry money and dates — the store stays schema-light.
///
/// Audit gaps closed: #4 (negative/unbounded money fabricates cash), #11 (no server-side validation),
/// #12 (no document size limit / DoS), and the sane-date edge of #15.
/// </summary>
internal static class WorkdeskRules
{
    // A single schedule item or register entry is tiny; 64 KB is generous and stops the 28 MB-narration
    // DoS. Settings holds every bank account + every saved statement figure, so it gets more room.
    public const int MaxDocBytes = 64 * 1024;
    public const int MaxSettingsBytes = 1024 * 1024;
    // Sanity ceiling, not a business limit — blocks absurd/garbage magnitudes while leaving enterprise
    // sums (tens/hundreds of crore) well within range. ponytail: raise if a real figure ever exceeds it.
    public const double MaxMoney = 1e12;

    public static readonly string[] LogDirs = { "in", "out" };
    public static readonly string[] ItemDirs = { "in", "out", "task" };
    public static readonly string[] Kinds = { "paid", "part", "skip" };

    /// <summary>A money field: absent/blank is allowed (callers decide if required); when present it must
    /// be a finite number within [min, MaxMoney].</summary>
    public static void Money(JsonNode? node, string name, Action<string> fail, double min = 0)
    {
        if (!Present(node)) return;
        if (!TryNum(node, out var v)) { fail($"{name} must be a number."); return; }
        if (double.IsNaN(v) || double.IsInfinity(v)) { fail($"{name} must be a real number."); return; }
        if (v < min) fail(min == 0 ? $"{name} cannot be negative." : $"{name} is out of range.");
        if (Math.Abs(v) > MaxMoney) fail($"{name} is unreasonably large.");
    }

    /// <summary>A day-of-month field (1..31) when present.</summary>
    public static void Day(JsonNode? node, string name, Action<string> fail)
    {
        if (!Present(node)) return;
        if (!TryNum(node, out var v) || v < 1 || v > 31 || v != Math.Floor(v))
            fail($"{name} must be a day between 1 and 31.");
    }

    /// <summary>An ISO date (YYYY-MM-DD) within a sane calendar range when present — rejects 0001/9999.</summary>
    public static void IsoDate(JsonNode? node, string name, Action<string> fail)
    {
        if (!Present(node)) return;
        var s = node!.GetValue<object>()?.ToString();
        if (!DateOnly.TryParseExact(s, "yyyy-MM-dd", out var d) || d.Year < 2000 || d.Year > 2100)
            fail($"{name} must be a real date between 2000 and 2100.");
    }

    public static void OneOf(JsonNode? node, string name, string[] allowed, Action<string> fail)
    {
        if (!Present(node)) return;
        var s = node!.GetValue<object>()?.ToString();
        if (s is not null && Array.IndexOf(allowed, s) < 0)
            fail($"{name} must be one of: {string.Join(", ", allowed)}.");
    }

    public static bool Present(JsonNode? n) =>
        n is not null && !(n is JsonValue v && v.TryGetValue<string>(out var s) && s.Length == 0);

    public static bool TryNum(JsonNode? n, out double v)
    {
        v = 0;
        if (n is not JsonValue jv) return false;
        if (jv.TryGetValue<double>(out v)) return true;
        if (jv.TryGetValue<string>(out var s) && double.TryParse(s, out v)) return true;
        return false;
    }

    public static JsonObject? AsObject(JsonNode? n) => n as JsonObject;
}

public class UpsertWorkdeskLogValidator : AbstractValidator<UpsertWorkdeskLogCommand>
{
    public UpsertWorkdeskLogValidator()
    {
        RuleFor(x => x.Data).Custom((data, ctx) =>
        {
            void Fail(string m) => ctx.AddFailure("data", m);
            if (data is null) { Fail("A document body is required."); return; }
            if (data.ToJsonString().Length > WorkdeskRules.MaxDocBytes)
            { Fail("This entry is too large."); return; }
            var o = WorkdeskRules.AsObject(data);
            if (o is null) return;   // opaque non-object payloads stay allowed, as before
            WorkdeskRules.Money(o["amt"], "Amount", Fail);
            WorkdeskRules.OneOf(o["dir"], "Direction", WorkdeskRules.LogDirs, Fail);
            WorkdeskRules.OneOf(o["kind"], "Status", WorkdeskRules.Kinds, Fail);
            WorkdeskRules.IsoDate(o["date"], "Date", Fail);
        });
    }
}

public class UpsertWorkdeskItemValidator : AbstractValidator<UpsertWorkdeskItemCommand>
{
    public UpsertWorkdeskItemValidator()
    {
        RuleFor(x => x.Data).Custom((data, ctx) =>
        {
            void Fail(string m) => ctx.AddFailure("data", m);
            if (data is null) { Fail("A document body is required."); return; }
            if (data.ToJsonString().Length > WorkdeskRules.MaxDocBytes)
            { Fail("This entry is too large."); return; }
            var o = WorkdeskRules.AsObject(data);
            if (o is null) return;
            WorkdeskRules.Money(o["amt"], "Fixed amount", Fail);
            WorkdeskRules.Money(o["est"], "Estimate", Fail);
            WorkdeskRules.OneOf(o["dir"], "Type", WorkdeskRules.ItemDirs, Fail);
            WorkdeskRules.Day(o["due"], "Due day", Fail);
            WorkdeskRules.Day(o["prep"], "Prepare day", Fail);
        });
    }
}

public class PutWorkdeskSettingsValidator : AbstractValidator<PutWorkdeskSettingsCommand>
{
    public PutWorkdeskSettingsValidator()
    {
        RuleFor(x => x.Data).Custom((data, ctx) =>
        {
            void Fail(string m) => ctx.AddFailure("data", m);
            if (data is null) { Fail("A settings body is required."); return; }
            if (data.ToJsonString().Length > WorkdeskRules.MaxSettingsBytes)
            { Fail("Settings payload is too large."); return; }
            var o = WorkdeskRules.AsObject(data);
            if (o is null) return;

            if (o["banks"] is JsonArray banks)
                foreach (var b in banks)
                {
                    var bank = WorkdeskRules.AsObject(b);
                    if (bank is null) continue;
                    // Ledger balance may be negative (an overdrawn OD); limit may not.
                    WorkdeskRules.Money(bank["balance"], "Bank balance", Fail, min: -WorkdeskRules.MaxMoney);
                    WorkdeskRules.Money(bank["odLimit"], "OD/CC limit", Fail);
                    WorkdeskRules.IsoDate(bank["balanceAsOf"], "Balance-as-of date", Fail);
                }

            if (o["stmt"] is JsonObject stmt)
                foreach (var kv in stmt)
                    WorkdeskRules.Money(WorkdeskRules.AsObject(kv.Value)?["balance"], "Statement balance",
                        Fail, min: -WorkdeskRules.MaxMoney);
        });
    }
}
