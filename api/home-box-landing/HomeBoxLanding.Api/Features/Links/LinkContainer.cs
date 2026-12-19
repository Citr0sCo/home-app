namespace HomeBoxLanding.Api.Features.Links;

public static class LinkContainer
{
    /// <summary>
    /// Stored for a link that is not a docker container, such as a link to
    /// another host, so no usage is shown for it.
    /// </summary>
    public const string None = "__none__";

    public static string? Normalise(string? containerName)
    {
        return string.IsNullOrWhiteSpace(containerName) ? null : containerName.Trim();
    }
}
