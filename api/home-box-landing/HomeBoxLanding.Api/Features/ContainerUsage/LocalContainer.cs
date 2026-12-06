using System.Text.RegularExpressions;

namespace HomeBoxLanding.Api.Features.ContainerUsage;

/// <summary>
/// Works out which container home-app itself runs in, so the docker host
/// that lists it can be recognised as the one it runs on, whatever its IP.
/// </summary>
public static class LocalContainer
{
    private static readonly Regex ShortId = new("^[0-9a-f]{12,64}$", RegexOptions.Compiled);
    private static readonly Regex FullId = new("(?:/containers/|docker-|/docker/)([0-9a-f]{64})", RegexOptions.Compiled);

    private static readonly Lazy<IReadOnlyList<string>> Identifiers = new(() => Find(
        Environment.MachineName,
        ReadFile("/proc/self/mountinfo"),
        ReadFile("/proc/self/cgroup")));

    public static IReadOnlyList<string> Ids => Identifiers.Value;

    /// <summary>
    /// Docker names a container's host after its ID unless a hostname is set,
    /// and mounts /etc/hostname from /var/lib/docker/containers/&lt;id&gt;/, so
    /// the ID shows up in the mount table either way.
    /// </summary>
    public static IReadOnlyList<string> Find(string? hostname, string? mountInfo, string? cgroup)
    {
        var ids = new List<string>();

        foreach (var text in new[] { mountInfo, cgroup })
        {
            if (string.IsNullOrEmpty(text))
                continue;

            ids.AddRange(FullId.Matches(text).Select(match => match.Groups[1].Value));
        }

        if (!string.IsNullOrWhiteSpace(hostname) && ShortId.IsMatch(hostname.ToLowerInvariant()))
            ids.Add(hostname.ToLowerInvariant());

        return ids.Distinct().ToList();
    }

    public static bool IsLocal(DockerContainer container, IReadOnlyList<string> localIds)
    {
        return localIds.Any(id => container.Id.StartsWith(id, StringComparison.OrdinalIgnoreCase));
    }

    private static string? ReadFile(string path)
    {
        try
        {
            return File.Exists(path) ? File.ReadAllText(path) : null;
        }
        catch (Exception)
        {
            return null;
        }
    }
}
