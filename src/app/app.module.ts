import { NgModule, isDevMode } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';
import { AppRoutingModule } from './app-routing.module';
import { AppComponent } from './app.component';
import { HomePageComponent } from '../pages/home-page/home-page.component';
import { WeatherService } from '../services/weather-service/weather.service';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { pendingRequestCancellationInterceptor } from '../services/pending-request-cancellation.interceptor';
import { snapshotFreshnessInterceptor } from '../services/snapshot-freshness.interceptor';
import { LinkService } from '../services/link-service/link.service';
import { UrlHealthCheckerComponent } from '../components/url-health-checker/url-health-checker.component';
import { LocationService } from '../services/location-service/location.service';
import { LinkRepository } from '../services/link-service/link.repository';
import { CustomLinkComponent } from '../components/custom-link/custom-link.component';
import { StatService } from '../services/stats-service/stat.service';
import { StatRepository } from '../services/stats-service/stat.repository';
import { ContainerUsageService } from '../services/container-usage-service/container-usage.service';
import { ContainerUsageRepository } from '../services/container-usage-service/container-usage.repository';
import { PlexService } from '../services/plex-service/plex.service';
import { PlexRepository } from '../services/plex-service/plex.repository';
import { BuildService } from '../services/build-service/build.service';
import { BuildRepository } from '../services/build-service/build.repository';
import { WeatherComponent } from '../components/weather/weather.component';
import { AddLinkComponent } from '../components/add-link/add-link.component';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { ResourceMonitorComponent } from '../components/resource-monitor/resource-monitor.component';
import { PlexDetailsComponent } from '../components/custom-link/custom-details/plex-details/plex-details.component';
import { ImportLinksComponent } from '../components/import-links/import-links.component';
import { ExportLinksComponent } from '../components/export-links/export-links.component';
import { WideButtonComponent } from '../components/wide-button/wide-button.component';
import { ServiceWorkerModule } from '@angular/service-worker';
import { FuelPriceService } from '../services/fuel-price-service/fuel-price.service';
import { FuelPriceRepository } from '../services/fuel-price-service/fuel-price.repository';
import { FuelPricesComponent } from '../components/fuel-prices/fuel-prices.component';
import { TimeagoModule, TimeagoPipe } from 'ngx-timeago';
import { CustomMapComponent } from '../components/custom-map/custom-map.component';
import { FuelPricesPageComponent } from '../pages/fuel-prices-page/fuel-prices-page.component';
import { HeaderComponent } from '../components/header/header.component';
import { MenuComponent } from '../components/menu/menu.component';
import { UpdateDockerAppsPageComponent } from '../pages/update-docker-apps-page/update-docker-apps-page.component';
import { LinksComponent } from '../components/links/links.component';
import { DeployInfoComponent } from '../components/deploy-info/deploy-info.component';
import { TopInfoComponent } from '../components/top-info/top-info.component';
import { PiholeDetailsComponent } from '../components/custom-link/custom-details/pihole-details/pihole-details.component';
import { PiHoleService } from '../services/pihole-service/pi-hole.service';
import { PiHoleRepository } from '../services/pihole-service/pi-hole-repository';
import { RadarrDetailsComponent } from '../components/custom-link/custom-details/radarr-details/radarr-details.component';
import { RadarrService } from '../services/radarr-service/radarr.service';
import { RadarrRepository } from '../services/radarr-service/radarr.repository';
import { SonarrDetailsComponent } from '../components/custom-link/custom-details/sonarr-details/sonarr-details.component';
import { SonarrService } from '../services/sonarr-service/sonarr.service';
import { SonarrRepository } from '../services/sonarr-service/sonarr.repository';
import { ConfigsService } from '../services/configs-service/configs.service';
import { ConfigsRepository } from '../services/configs-service/configs.repository';
import { CdkDrag, CdkDragHandle, CdkDropList } from '@angular/cdk/drag-drop';
import { LidarrDetailsComponent } from '../components/custom-link/custom-details/lidarr-details/lidarr-details.component';
import { ReadarrDetailsComponent } from '../components/custom-link/custom-details/readarr-details/readarr-details.component';
import { LidarrService } from '../services/lidarr-service/lidarr.service';
import { LidarrRepository } from '../services/lidarr-service/lidarr.repository';
import { ReadarrService } from '../services/readarr-service/readarr.service';
import { ReadarrRepository } from '../services/readarr-service/readarr.repository';
import { ColumnComponent } from '../components/column/column.component';
import { FolderComponent } from '../components/folder/folder.component';
import { AddFolderComponent } from '../components/add-folder/add-folder.component';
import { NotepadService } from '../services/notepad-service/notepad.service';
import { NotepadRepository } from '../services/notepad-service/notepad.repository';
import { NotepadPageComponent } from '../pages/notepad-page/notepad-page.component';
import {
    UptimeKumaDetailsComponent
} from '../components/custom-link/custom-details/uptime-kuma-details/uptime-kuma-details.component';
import { UptimeKumaService } from '../services/uptime-kuma-service/uptime-kuma.service';
import { UptimeKumaRepository } from '../services/uptime-kuma-service/uptime-kuma-repository';
import { WidgetSkeletonComponent } from '../components/widget-skeleton/widget-skeleton.component';
import { SettingsPageComponent } from '../pages/settings-page/settings-page.component';
import { QBitTorrentDetailsComponent } from '../components/custom-link/custom-details/qbittorrent-details/qbittorrent-details.component';
import { QBitTorrentService } from '../services/qbittorrent-service/qbittorrent.service';
import { QBitTorrentRepository } from '../services/qbittorrent-service/qbittorrent.repository';
import { NzbGetDetailsComponent } from '../components/custom-link/custom-details/nzbget-details/nzbget-details.component';
import { NzbGetService } from '../services/nzbget-service/nzbget.service';
import { NzbGetRepository } from '../services/nzbget-service/nzbget.repository';
import { TautulliDetailsComponent } from '../components/custom-link/custom-details/tautulli-details/tautulli-details.component';
import { TautulliService } from '../services/tautulli-service/tautulli.service';
import { TautulliRepository } from '../services/tautulli-service/tautulli.repository';
import { SoulseekDetailsComponent } from '../components/custom-link/custom-details/soulseek-details/soulseek-details.component';
import { SoulseekService } from '../services/soulseek-service/soulseek.service';
import { SoulseekRepository } from '../services/soulseek-service/soulseek.repository';

@NgModule({
    declarations: [
        AppComponent,
        HomePageComponent,
        FuelPricesPageComponent,
        SettingsPageComponent,
        UrlHealthCheckerComponent,
        CustomLinkComponent,
        PlexDetailsComponent,
        WeatherComponent,
        AddLinkComponent,
        ResourceMonitorComponent,
        ImportLinksComponent,
        ExportLinksComponent,
        WideButtonComponent,
        FuelPricesComponent,
        CustomMapComponent,
        HeaderComponent,
        MenuComponent,
        UpdateDockerAppsPageComponent,
        LinksComponent,
        DeployInfoComponent,
        TopInfoComponent,
        PiholeDetailsComponent,
        RadarrDetailsComponent,
        SonarrDetailsComponent,
        LidarrDetailsComponent,
        ReadarrDetailsComponent,
        ColumnComponent,
        FolderComponent,
        AddFolderComponent,
        NotepadPageComponent,
        UptimeKumaDetailsComponent,
        QBitTorrentDetailsComponent,
        NzbGetDetailsComponent,
        TautulliDetailsComponent,
        SoulseekDetailsComponent,
        WidgetSkeletonComponent
    ],
    bootstrap: [AppComponent],
    imports: [BrowserModule,
        AppRoutingModule,
        ReactiveFormsModule,
        FormsModule,
        ServiceWorkerModule.register('ngsw-worker.js', {
            enabled: !isDevMode(),
            registrationStrategy: 'registerWhenStable:30000'
        }),
        TimeagoModule.forRoot(),
        CdkDrag, CdkDropList, CdkDragHandle, TimeagoPipe
    ],
    exports: [
        LinksComponent,
        TopInfoComponent,
        DeployInfoComponent
    ],
    providers: [
        WeatherService,
        LinkService,
        LocationService,
        LinkRepository,
        StatService,
        StatRepository,
        ContainerUsageService,
        ContainerUsageRepository,
        PlexService,
        PlexRepository,
        BuildService,
        BuildRepository,
        FuelPriceService,
        FuelPriceRepository,
        PiHoleService,
        PiHoleRepository,
        RadarrService,
        RadarrRepository,
        SonarrService,
        SonarrRepository,
        ConfigsService,
        ConfigsRepository,
        LidarrService,
        LidarrRepository,
        ReadarrService,
        ReadarrRepository,
        NotepadService,
        NotepadRepository,
        UptimeKumaService,
        UptimeKumaRepository,
        QBitTorrentService,
        QBitTorrentRepository,
        NzbGetService,
        NzbGetRepository,
        TautulliService,
        TautulliRepository,
        SoulseekService,
        SoulseekRepository,
        provideHttpClient(withInterceptors([pendingRequestCancellationInterceptor, snapshotFreshnessInterceptor]))
    ]
})
export class AppModule {
}
