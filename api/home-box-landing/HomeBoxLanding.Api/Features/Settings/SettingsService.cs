using HomeBoxLanding.Api.Data;
using HomeBoxLanding.Api.Features.Settings.Types;
using Microsoft.EntityFrameworkCore;

namespace HomeBoxLanding.Api.Features.Settings;

public class SettingsService
{
    private static readonly IReadOnlyList<SettingDefinition> Definitions = new List<SettingDefinition>
    {
        new() { Key = "weatherApiKey", Label = "Weather API key", Description = "OpenWeatherMap API key used for the weather widget.", IsSecret = true },
        new() { Key = "mapsApiKey", Label = "Maps API key", Description = "Mapbox access token used for map widgets.", IsSecret = true },
        new() { Key = "tautulliApiKey", Label = "Tautulli API key", Description = "API key shared by the Tautulli and Plex widgets.", IsSecret = true },
        new() { Key = "radarrApiKey", Label = "Radarr API key", Description = "API key used by the Radarr widget.", IsSecret = true },
        new() { Key = "sonarrApiKey", Label = "Sonarr API key", Description = "API key used by the Sonarr widget.", IsSecret = true },
        new() { Key = "lidarrApiKey", Label = "Lidarr API key", Description = "API key used by the Lidarr widget.", IsSecret = true },
        new() { Key = "readarrApiKey", Label = "Readarr API key", Description = "API key used by the Readarr widget.", IsSecret = true },
        new() { Key = "piHoleApiKey", Label = "Pi-hole API key", Description = "Password or API key used by the Pi-hole widget.", IsSecret = true },
        new() { Key = "uptimeKumaApiKey", Label = "Uptime Kuma API key", Description = "API key used to authenticate with Uptime Kuma metrics.", IsSecret = true },
        new() { Key = "soulseekApiKey", Label = "Soulseek API key", Description = "API key configured in slskd (sent as X-API-Key) used by the Soulseek widget to read transfer history over the last 30 days.", IsSecret = true },
        new() { Key = "nzbgetUsername", Label = "NZBGet username", Description = "Username used by the NZBGet widget to authenticate with the NZBGet RPC API.", IsSecret = false },
        new() { Key = "nzbgetPassword", Label = "NZBGet password", Description = "Password used by the NZBGet widget to authenticate with the NZBGet RPC API.", IsSecret = true },
        new() { Key = "fuelFinderClientId", Label = "Fuel Finder client ID", Description = "Client ID used to retrieve UK fuel prices.", IsSecret = true },
        new() { Key = "fuelFinderClientSecret", Label = "Fuel Finder client secret", Description = "Client secret used to retrieve UK fuel prices.", IsSecret = true },
        new() { Key = "dockerHosts", Label = "Docker hosts", Description = "Docker socket proxy addresses, separated by commas (for example 192.168.1.10:2375). Their containers' CPU and memory are shown on links, and the host home-app runs on also feeds the top bar.", IsSecret = false },
        new() { Key = "minioEndpoint", Label = "MinIO endpoint", Description = "MinIO host and port used for uploaded link icons.", IsSecret = false },
        new() { Key = "minioAccessKey", Label = "MinIO access key", Description = "Access key used for uploaded link icons.", IsSecret = true },
        new() { Key = "minioSecretKey", Label = "MinIO secret key", Description = "Secret key used for uploaded link icons.", IsSecret = true },
        new() { Key = "minioCdnUrl", Label = "MinIO CDN URL", Description = "Public CDN URL for uploaded link icons.", IsSecret = false },
        new() { Key = "minioBucketName", Label = "MinIO bucket name", Description = "Bucket used for uploaded link icons.", IsSecret = false }
    };

    private readonly DatabaseContext _databaseContext;

    public SettingsService(DatabaseContext databaseContext)
    {
        _databaseContext = databaseContext;
    }

    public string? Resolve(string key)
    {
        var storedValue = _databaseContext.Set<SettingRecord>()
            .AsNoTracking()
            .FirstOrDefault(setting => setting.Key == key)?.Value;

        return string.IsNullOrWhiteSpace(storedValue) ? null : storedValue;
    }

    public static string? ResolveValue(string key)
    {
        using var databaseContext = new DatabaseContext();
        return new SettingsService(databaseContext).Resolve(key);
    }

    public SettingsResponse GetAll()
    {
        var storedSettings = _databaseContext.Set<SettingRecord>()
            .AsNoTracking()
            .ToDictionary(setting => setting.Key, setting => setting.Value);

        return new SettingsResponse
        {
            Settings = Definitions.Select(definition =>
            {
                var value = storedSettings.TryGetValue(definition.Key, out var storedValue) && !string.IsNullOrWhiteSpace(storedValue)
                    ? storedValue
                    : string.Empty;

                return new Setting
                {
                    Key = definition.Key,
                    Label = definition.Label,
                    Description = definition.Description,
                    Value = value,
                    IsSecret = definition.IsSecret,
                    IsConfigured = !string.IsNullOrWhiteSpace(value)
                };
            }).ToList()
        };
    }

    public SettingsResponse Update(UpdateSettingsRequest request)
    {
        var validKeys = Definitions.Select(definition => definition.Key).ToHashSet(StringComparer.Ordinal);

        foreach (var setting in request.Settings.Where(setting => validKeys.Contains(setting.Key)))
        {
            var record = _databaseContext.Set<SettingRecord>().Find(setting.Key);
            var value = setting.Value?.Trim() ?? string.Empty;

            if (string.IsNullOrWhiteSpace(value))
            {
                if (record is not null)
                    _databaseContext.Set<SettingRecord>().Remove(record);
            }
            else if (record is null)
            {
                _databaseContext.Set<SettingRecord>().Add(new SettingRecord { Key = setting.Key, Value = value });
            }
            else
            {
                record.Value = value;
            }
        }

        _databaseContext.SaveChanges();
        return GetAll();
    }
}
