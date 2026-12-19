using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace HomeBoxLanding.Api.Migrations;

public partial class RenameSettingKeys : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'weatherApiKey' WHERE \"Key\" = 'ASPNETCORE_WEATHER_API_KEY';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'mapsApiKey' WHERE \"Key\" = 'ASPNETCORE_MAPS_API_KEY';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'tautulliApiKey' WHERE \"Key\" = 'ASPNETCORE_TAUTULLI_API_KEY';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'radarrApiKey' WHERE \"Key\" = 'ASPNETCORE_RADARR_API_KEY';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'sonarrApiKey' WHERE \"Key\" = 'ASPNETCORE_SONARR_API_KEY';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'lidarrApiKey' WHERE \"Key\" = 'ASPNETCORE_LIDARR_API_KEY';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'readarrApiKey' WHERE \"Key\" = 'ASPNETCORE_READARR_API_KEY';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'piHoleApiKey' WHERE \"Key\" = 'ASPNETCORE_PIHOLE_API_KEY';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'uptimeKumaApiKey' WHERE \"Key\" = 'ASPNETCORE_UPTIME_KUMA_API_KEY';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'soulseekApiKey' WHERE \"Key\" = 'ASPNETCORE_SOULSEEK_API_KEY';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'nzbgetUsername' WHERE \"Key\" = 'ASPNETCORE_NZBGET_USERNAME';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'nzbgetPassword' WHERE \"Key\" = 'ASPNETCORE_NZBGET_PASSWORD';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'fuelFinderClientId' WHERE \"Key\" = 'ASPNETCORE_FUEL_FINDER_CLIENT_ID';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'fuelFinderClientSecret' WHERE \"Key\" = 'ASPNETCORE_FUEL_FINDER_CLIENT_SECRET';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'dockerHosts' WHERE \"Key\" = 'ASPNETCORE_DOCKER_HOSTS';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'minioEndpoint' WHERE \"Key\" = 'ASPNETCORE_MINIO_ENDPOINT';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'minioAccessKey' WHERE \"Key\" = 'ASPNETCORE_MINIO_ACCESS_KEY';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'minioSecretKey' WHERE \"Key\" = 'ASPNETCORE_MINIO_SECRET_KEY';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'minioCdnUrl' WHERE \"Key\" = 'ASPNETCORE_MINIO_CDN_URL';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'minioBucketName' WHERE \"Key\" = 'ASPNETCORE_MINIO_BUCKET_NAME';");
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'ASPNETCORE_WEATHER_API_KEY' WHERE \"Key\" = 'weatherApiKey';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'ASPNETCORE_MAPS_API_KEY' WHERE \"Key\" = 'mapsApiKey';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'ASPNETCORE_TAUTULLI_API_KEY' WHERE \"Key\" = 'tautulliApiKey';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'ASPNETCORE_RADARR_API_KEY' WHERE \"Key\" = 'radarrApiKey';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'ASPNETCORE_SONARR_API_KEY' WHERE \"Key\" = 'sonarrApiKey';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'ASPNETCORE_LIDARR_API_KEY' WHERE \"Key\" = 'lidarrApiKey';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'ASPNETCORE_READARR_API_KEY' WHERE \"Key\" = 'readarrApiKey';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'ASPNETCORE_PIHOLE_API_KEY' WHERE \"Key\" = 'piHoleApiKey';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'ASPNETCORE_UPTIME_KUMA_API_KEY' WHERE \"Key\" = 'uptimeKumaApiKey';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'ASPNETCORE_SOULSEEK_API_KEY' WHERE \"Key\" = 'soulseekApiKey';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'ASPNETCORE_NZBGET_USERNAME' WHERE \"Key\" = 'nzbgetUsername';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'ASPNETCORE_NZBGET_PASSWORD' WHERE \"Key\" = 'nzbgetPassword';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'ASPNETCORE_FUEL_FINDER_CLIENT_ID' WHERE \"Key\" = 'fuelFinderClientId';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'ASPNETCORE_FUEL_FINDER_CLIENT_SECRET' WHERE \"Key\" = 'fuelFinderClientSecret';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'ASPNETCORE_DOCKER_HOSTS' WHERE \"Key\" = 'dockerHosts';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'ASPNETCORE_MINIO_ENDPOINT' WHERE \"Key\" = 'minioEndpoint';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'ASPNETCORE_MINIO_ACCESS_KEY' WHERE \"Key\" = 'minioAccessKey';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'ASPNETCORE_MINIO_SECRET_KEY' WHERE \"Key\" = 'minioSecretKey';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'ASPNETCORE_MINIO_CDN_URL' WHERE \"Key\" = 'minioCdnUrl';");
        migrationBuilder.Sql("UPDATE \"Settings\" SET \"Key\" = 'ASPNETCORE_MINIO_BUCKET_NAME' WHERE \"Key\" = 'minioBucketName';");
    }
}
