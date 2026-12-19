import { ISetting } from './types/setting.type';

export interface ISettingGroup {
    id: string;
    name: string;
    icon: string;
    settings: Array<ISetting>;
    configuredCount: number;
}

interface ISettingGroupDefinition {
    id: string;
    name: string;
    icon: string;
    keys: Array<string>;
}

// Display order of the apps on the settings page.
const SETTING_GROUPS: Array<ISettingGroupDefinition> = [
    { id: 'weather', name: 'Weather', icon: 'fas fa-cloud-sun', keys: ['weatherApiKey'] },
    { id: 'maps', name: 'Maps', icon: 'fas fa-map-marked-alt', keys: ['mapsApiKey'] },
    { id: 'fuel-finder', name: 'Fuel Finder', icon: 'fas fa-gas-pump', keys: ['fuelFinderClientId', 'fuelFinderClientSecret'] },
    { id: 'plex', name: 'Plex & Tautulli', icon: 'fas fa-play-circle', keys: ['tautulliApiKey'] },
    { id: 'radarr', name: 'Radarr', icon: 'fas fa-film', keys: ['radarrApiKey'] },
    { id: 'sonarr', name: 'Sonarr', icon: 'fas fa-tv', keys: ['sonarrApiKey'] },
    { id: 'lidarr', name: 'Lidarr', icon: 'fas fa-music', keys: ['lidarrApiKey'] },
    { id: 'readarr', name: 'Readarr', icon: 'fas fa-book', keys: ['readarrApiKey'] },
    { id: 'pihole', name: 'Pi-hole', icon: 'fas fa-shield-alt', keys: ['piHoleApiKey'] },
    { id: 'uptime-kuma', name: 'Uptime Kuma', icon: 'fas fa-heartbeat', keys: ['uptimeKumaApiKey'] },
    { id: 'soulseek', name: 'Soulseek', icon: 'fas fa-download', keys: ['soulseekApiKey'] },
    { id: 'nzbget', name: 'NZBGet', icon: 'fas fa-download', keys: ['nzbgetUsername', 'nzbgetPassword'] },
    { id: 'minio', name: 'MinIO', icon: 'fas fa-database', keys: ['minioEndpoint', 'minioAccessKey', 'minioSecretKey', 'minioCdnUrl', 'minioBucketName'] },
    { id: 'docker-hosts', name: 'Docker hosts', icon: 'fab fa-docker', keys: ['dockerHosts'] },
    { id: 'docker-updates', name: 'Docker updates', icon: 'fas fa-cloud-download-alt', keys: ['updateScriptRoot'] }
];

const OTHER_GROUP: Omit<ISettingGroupDefinition, 'keys'> = { id: 'other', name: 'Other', icon: 'fas fa-sliders-h' };

/**
 * Groups settings by the app they configure, in display order. Settings keep
 * their object identity so edits in a group are reflected in the flat list
 * that gets saved. Unknown keys fall into "Other" so nothing is hidden.
 */
export function groupSettingsByApp(settings: Array<ISetting>): Array<ISettingGroup> {
    const groupIdByKey = new Map<string, string>();
    SETTING_GROUPS.forEach((group) => group.keys.forEach((key) => groupIdByKey.set(key, group.id)));

    return [...SETTING_GROUPS, { ...OTHER_GROUP, keys: [] }]
        .map((group) => {
            const groupSettings = settings
                .filter((setting) => (groupIdByKey.get(setting.key) ?? OTHER_GROUP.id) === group.id)
                .sort((a, b) => order(group.keys, a.key) - order(group.keys, b.key));

            return {
                id: group.id,
                name: group.name,
                icon: group.icon,
                settings: groupSettings,
                configuredCount: groupSettings.filter((setting) => setting.isConfigured).length
            };
        })
        .filter((group) => group.settings.length > 0);
}

function order(keys: Array<string>, key: string): number {
    const index = keys.indexOf(key);
    return index === -1 ? keys.length : index;
}
