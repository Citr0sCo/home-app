using HomeBoxLanding.Api.Data;
using HomeBoxLanding.Api.Features.Columns;
using HomeBoxLanding.Api.Features.Columns.Types;
using HomeBoxLanding.Api.Features.Folders.Types;
using HomeBoxLanding.Api.Features.Links;
using HomeBoxLanding.Api.Features.Links.Types;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using NUnit.Framework;

namespace HomeBoxLanding.Api.Tests.Features.Links;

[TestFixture]
[NonParallelizable]
public class LinksRepositoryTests
{
    private const string DatabasePath = "assets/home-app.db";

    [SetUp]
    public async Task SetUp()
    {
        DeleteDatabase();

        await using var context = new DatabaseContext();
        await context.Database.MigrateAsync();
    }

    [TearDown]
    public void TearDown()
    {
        DeleteDatabase();
    }

    [Test]
    public async Task UpdateLink_UpdatesIpHostWhenOptionalFieldsAreMissing()
    {
        var linkIdentifier = Guid.NewGuid();
        var columnIdentifier = Guid.NewGuid();

        await using (var context = new DatabaseContext())
        {
            var column = new ColumnRecord
            {
                Identifier = columnIdentifier,
                Name = "Services",
                Icon = "server",
                SortOrder = 0
            };

            context.Add(column);
            context.Add(new LinkRecord
            {
                Identifier = linkIdentifier,
                Name = "Router",
                Url = "http://192.168.1.10",
                Host = "192.168.1.10",
                Port = 80,
                IconUrl = null,
                Column = column
            });

            await context.SaveChangesAsync();
        }

        var response = await new LinksRepository().UpdateLink(new UpdateLinkRequest
        {
            Link = new Link
            {
                Identifier = linkIdentifier,
                Host = "192.168.1.11"
            }
        });

        Assert.That(response.HasError, Is.False);
        Assert.That(response.Link?.Host, Is.EqualTo("192.168.1.11"));
    }

    [Test]
    public async Task UpdateLink_SavesTheChosenContainer()
    {
        var linkIdentifier = await AddLink("Immich", containerName: null);

        var response = await new LinksRepository().UpdateLink(new UpdateLinkRequest
        {
            Link = new Link { Identifier = linkIdentifier, ContainerName = " immich_server " }
        });

        Assert.That(response.HasError, Is.False);
        Assert.That(response.Link?.ContainerName, Is.EqualTo("immich_server"));
        Assert.That(new LinksRepository().GetLinkByReference(linkIdentifier)?.ContainerName, Is.EqualTo("immich_server"));
    }

    [Test]
    public async Task UpdateLink_KeepsALinkMarkedAsNotAContainer()
    {
        var linkIdentifier = await AddLink("Google", containerName: null);

        var response = await new LinksRepository().UpdateLink(new UpdateLinkRequest
        {
            Link = new Link { Identifier = linkIdentifier, ContainerName = LinkContainer.None }
        });

        Assert.That(response.Link?.ContainerName, Is.EqualTo(LinkContainer.None));
    }

    [Test]
    public async Task UpdateLink_ClearsTheContainerSoTheLinkMatchesByNameAgain()
    {
        var linkIdentifier = await AddLink("Sonarr", containerName: "sonarr-old");

        var response = await new LinksRepository().UpdateLink(new UpdateLinkRequest
        {
            Link = new Link { Identifier = linkIdentifier, ContainerName = "" }
        });

        Assert.That(response.Link?.ContainerName, Is.Null);
        Assert.That(new LinksRepository().GetLinkByReference(linkIdentifier)?.ContainerName, Is.Null);
    }

    [Test]
    public async Task ImportColumns_PreservesLinkIdentifierAndLastAccessTimestamp()
    {
        var linkIdentifier = Guid.NewGuid();
        var columnIdentifier = Guid.NewGuid();
        var lastAccessedAt = new DateTime(2026, 1, 1, 12, 0, 0, DateTimeKind.Utc);

        await using (var context = new DatabaseContext())
        {
            var column = new ColumnRecord
            {
                Identifier = columnIdentifier,
                Name = "Services",
                Icon = "server",
                SortOrder = 0
            };

            context.Add(column);
            context.Add(new LinkRecord
            {
                Identifier = linkIdentifier,
                Name = "Dashboard",
                Url = "https://old.example.com",
                Host = "old.example.com",
                Port = 443,
                IsSecure = true,
                Column = column
            });
            await context.SaveChangesAsync();
        }

        var lastAccessRepository = new LinkLastAccessRepository();
        await lastAccessRepository.RecordAsync(linkIdentifier, lastAccessedAt);

        var response = await new ColumnsRepository().Import(new ImportColumnsRequest
        {
            Columns =
            [
                new Column
                {
                    Identifier = columnIdentifier,
                    Name = "Services",
                    Icon = "server",
                    SortOrder = 0,
                    Links =
                    [
                        new Link
                        {
                            Identifier = linkIdentifier,
                            Name = "Dashboard",
                            Url = "https://new.example.com",
                            Host = "new.example.com",
                            Port = 443,
                            IsSecure = true,
                            ColumnId = columnIdentifier
                        }
                    ]
                }
            ]
        });

        Assert.That(response.HasError, Is.False);
        var lastAccess = await lastAccessRepository.GetAllAsync();
        Assert.That(lastAccess.Single().LinkIdentifier, Is.EqualTo(linkIdentifier));
        Assert.That(lastAccess.Single().LastAccessedAt, Is.EqualTo(lastAccessedAt));

        await using var resultContext = new DatabaseContext();
        var updatedLink = await resultContext.Links.SingleAsync();
        Assert.That(updatedLink.Identifier, Is.EqualTo(linkIdentifier));
        Assert.That(updatedLink.Url, Is.EqualTo("https://new.example.com"));
    }

    [Test]
    public async Task ImportColumns_KeepsEveryLinksContainerChoice()
    {
        var columnIdentifier = Guid.NewGuid();

        var response = await new ColumnsRepository().Import(new ImportColumnsRequest
        {
            Columns =
            [
                new Column
                {
                    Identifier = columnIdentifier,
                    Name = "Services",
                    Icon = "server",
                    SortOrder = 0,
                    Links =
                    [
                        ImportedLink("Qbittorrent", "qbittorrent@docker-local", columnIdentifier),
                        ImportedLink("Immich", "stack:immich", columnIdentifier),
                        ImportedLink("Router", LinkContainer.None, columnIdentifier),
                        ImportedLink("Plex", "  plex@docker-nas  ", columnIdentifier),
                        ImportedLink("Matched by name", null, columnIdentifier)
                    ],
                    Folders =
                    [
                        new Folder
                        {
                            Identifier = Guid.NewGuid(),
                            Name = "Media",
                            Icon = "folder",
                            SortOrder = 0,
                            ColumnId = columnIdentifier,
                            Links = [ImportedLink("Radarr", "radarr@docker-nas", columnIdentifier)]
                        }
                    ]
                }
            ]
        });

        Assert.That(response.HasError, Is.False);

        await using var context = new DatabaseContext();
        var containers = (await context.Links.ToListAsync()).ToDictionary(x => x.Name!, x => x.ContainerName);

        Assert.That(containers["Qbittorrent"], Is.EqualTo("qbittorrent@docker-local"));
        Assert.That(containers["Immich"], Is.EqualTo("stack:immich"));
        Assert.That(containers["Router"], Is.EqualTo(LinkContainer.None));
        Assert.That(containers["Plex"], Is.EqualTo("plex@docker-nas"));
        Assert.That(containers["Matched by name"], Is.Null);
        Assert.That(containers["Radarr"], Is.EqualTo("radarr@docker-nas"));
    }

    [Test]
    public async Task ImportLinks_KeepsEveryLinksContainerChoice()
    {
        var columnIdentifier = Guid.NewGuid();

        await using (var setupContext = new DatabaseContext())
        {
            setupContext.Add(new ColumnRecord
            {
                Identifier = columnIdentifier,
                Name = "Services",
                Icon = "server",
                SortOrder = 0
            });
            await setupContext.SaveChangesAsync();
        }

        var response = await new LinksRepository().ImportLinks(new ImportLinksRequest
        {
            Links =
            [
                ImportedLink("Sonarr", "sonarr@docker-local", columnIdentifier),
                ImportedLink("Immich", "stack:immich", columnIdentifier),
                ImportedLink("Router", LinkContainer.None, columnIdentifier),
                ImportedLink("Matched by name", "   ", columnIdentifier)
            ]
        });

        Assert.That(response.HasError, Is.False);

        await using var context = new DatabaseContext();
        var containers = (await context.Links.ToListAsync()).ToDictionary(x => x.Name!, x => x.ContainerName);

        Assert.That(containers["Sonarr"], Is.EqualTo("sonarr@docker-local"));
        Assert.That(containers["Immich"], Is.EqualTo("stack:immich"));
        Assert.That(containers["Router"], Is.EqualTo(LinkContainer.None));
        Assert.That(containers["Matched by name"], Is.Null);
    }

    private static Link ImportedLink(string name, string? containerName, Guid columnIdentifier)
    {
        return new Link
        {
            Identifier = Guid.NewGuid(),
            ContainerName = containerName,
            Name = name,
            Url = $"https://{name}.example.com",
            Host = $"{name}.example.com",
            Port = 443,
            IsSecure = true,
            SortOrder = 0,
            ColumnId = columnIdentifier
        };
    }

    private static void DeleteDatabase()
    {
        SqliteConnection.ClearAllPools();

        foreach (var path in new[] { DatabasePath, $"{DatabasePath}-shm", $"{DatabasePath}-wal" })
        {
            if (File.Exists(path))
                File.Delete(path);
        }
    }

    private static async Task<Guid> AddLink(string name, string? containerName)
    {
        var linkIdentifier = Guid.NewGuid();

        await using var context = new DatabaseContext();
        var column = new ColumnRecord
        {
            Identifier = Guid.NewGuid(),
            Name = "Services",
            Icon = "server",
            SortOrder = 0
        };

        context.Add(column);
        context.Add(new LinkRecord
        {
            Identifier = linkIdentifier,
            Name = name,
            Url = "http://10.0.0.20",
            Host = "10.0.0.20",
            Port = 80,
            ContainerName = containerName,
            Column = column
        });

        await context.SaveChangesAsync();
        return linkIdentifier;
    }
}
