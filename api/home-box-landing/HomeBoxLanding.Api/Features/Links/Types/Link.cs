using HomeBoxLanding.Api.Features.Columns.Types;

namespace HomeBoxLanding.Api.Features.Links.Types;

public class Link
{
    public Guid? Identifier { get; set; }
    /// <summary>
    /// The docker container whose usage the link shows: null to match one by
    /// the link's name, <see cref="LinkContainer.None"/> for a link that is
    /// not a container.
    /// </summary>
    public string? ContainerName { get; set; }
    public string? Name { get; set; }
    public string? Url { get; set; }
    public string? Host { get; set; }
    public int Port { get; set; }
    public bool IsSecure { get; set; }
    public string? IconUrl { get; set; }
    public int SortOrder { get; set; }
    public string? Category { get; set; }
    public Guid ColumnId { get; set; }
    public Guid? FolderId { get; set; }
}