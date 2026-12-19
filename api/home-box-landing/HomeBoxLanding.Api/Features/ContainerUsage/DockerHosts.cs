using System.Text.RegularExpressions;
using HomeBoxLanding.Api.Features.Settings;

namespace HomeBoxLanding.Api.Features.ContainerUsage;

/// <summary>
/// Reads the docker socket proxy addresses entered on the settings page.
/// </summary>
public static class DockerHosts
{
    public const string EnvironmentVariable = "ASPNETCORE_DOCKER_HOSTS";
    public const int DefaultPort = 2375;

    private static readonly Regex Address = new(
        @"^(?:(?<scheme>https?)://)?(?<host>\[[^\]]+\]|[^:/\s]+)(?::(?<port>\d{1,5}))?/?$",
        RegexOptions.IgnoreCase | RegexOptions.Compiled);

    /// <summary>
    /// The value saved on the settings page, or the environment variable.
    /// </summary>
    public static string? ReadSetting()
    {
        try
        {
            return SettingsService.ResolveValue(EnvironmentVariable);
        }
        catch (Exception)
        {
            // The settings table is not there yet, for example before the
            // first migration has run.
            return Environment.GetEnvironmentVariable(EnvironmentVariable);
        }
    }

    /// <summary>
    /// Accepts addresses separated by commas, semicolons, spaces or new lines,
    /// with or without a scheme or port ("192.168.1.10" becomes
    /// "http://192.168.1.10:2375"). Anything that is not an address is skipped.
    /// </summary>
    public static IReadOnlyList<string> Parse(string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
            return Array.Empty<string>();

        return value
            .Split(new[] { ',', ';', ' ', '\n', '\r', '\t' }, StringSplitOptions.RemoveEmptyEntries)
            .Select(Normalise)
            .OfType<string>()
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();
    }

    private static string? Normalise(string candidate)
    {
        var match = Address.Match(candidate.Trim());
        if (!match.Success)
            return null;

        var scheme = match.Groups["scheme"].Success ? match.Groups["scheme"].Value.ToLowerInvariant() : "http";
        var port = match.Groups["port"].Success ? int.Parse(match.Groups["port"].Value) : DefaultPort;

        if (port is < 1 or > 65535)
            return null;

        return $"{scheme}://{match.Groups["host"].Value.ToLowerInvariant()}:{port}";
    }
}
