import { groupSettingsByApp } from './setting-groups';
import { ISetting } from './types/setting.type';

function setting(key: string, isConfigured: boolean = false): ISetting {
    return { key, environmentVariable: key.toUpperCase(), label: key, description: '', value: isConfigured ? 'x' : '', isSecret: true, isConfigured };
}

describe('groupSettingsByApp', () => {
    it('groups settings by app in display order and drops empty groups', () => {
        const groups = groupSettingsByApp([
            setting('minioBucketName'),
            setting('weatherApiKey'),
            setting('minioEndpoint'),
            setting('fuelFinderClientSecret'),
            setting('fuelFinderClientId')
        ]);

        expect(groups.map((group) => group.id)).toEqual(['weather', 'fuel-finder', 'minio']);
        expect(groups[1].settings.map((s) => s.key)).toEqual(['fuelFinderClientId', 'fuelFinderClientSecret']);
        expect(groups[2].settings.map((s) => s.key)).toEqual(['minioEndpoint', 'minioBucketName']);
    });

    it('counts configured settings per group', () => {
        const [minio] = groupSettingsByApp([setting('minioEndpoint', true), setting('minioAccessKey'), setting('minioSecretKey', true)]);

        expect(minio.configuredCount).toBe(2);
        expect(minio.settings.length).toBe(3);
    });

    it('puts unknown settings in a trailing "Other" group instead of hiding them', () => {
        const groups = groupSettingsByApp([setting('somethingNew'), setting('radarrApiKey')]);

        expect(groups.map((group) => group.name)).toEqual(['Radarr', 'Other']);
        expect(groups[1].settings[0].key).toBe('somethingNew');
    });

    it('keeps the original setting objects so edits reach the saved list', () => {
        const original = setting('sonarrApiKey');

        const [sonarr] = groupSettingsByApp([original]);

        expect(sonarr.settings[0]).toBe(original);
    });
});
