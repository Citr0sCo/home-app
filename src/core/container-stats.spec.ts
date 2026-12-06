import { assignedContainerNames, findContainerStats, formatBytes, NO_CONTAINER, resolveContainerStats } from './container-stats';
import { IStatModel } from '../services/stats-service/types/stat-model.type';

const stat = (name: string): IStatModel => ({
    name,
    cpuUsage: { percentage: 1, total: 0, used: 0 },
    memoryUsage: { percentage: 1, total: 0, used: 0 },
    diskUsage: { percentage: 1, total: 0, used: 0 }
});

describe('findContainerStats', () => {
    const stats = [stat('sonarr'), stat('sonarr-4k'), stat('uptime-kuma'), stat('home-app-radarr-1'), stat('pihole')];

    it('matches names ignoring case, spaces and punctuation', () => {
        expect(findContainerStats('Uptime Kuma', stats)?.name).toBe('uptime-kuma');
        expect(findContainerStats('Pi-hole', stats)?.name).toBe('pihole');
    });

    it('prefers an exact match over containers that contain the name', () => {
        expect(findContainerStats('Sonarr', stats)?.name).toBe('sonarr');
    });

    it('falls back to the only container that contains the name', () => {
        expect(findContainerStats('Radarr', stats)?.name).toBe('home-app-radarr-1');
    });

    it('shows nothing when the match is ambiguous, missing or too short', () => {
        expect(findContainerStats('arr', [stat('sonarr-a'), stat('radarr-b')])).toBeNull();
        expect(findContainerStats('Grafana', stats)).toBeNull();
        expect(findContainerStats('Pi', stats)).toBeNull();
        expect(findContainerStats(null, stats)).toBeNull();
    });
});

describe('resolveContainerStats', () => {
    const stats = [stat('sonarr'), stat('immich_server'), stat('immich_machine_learning')];

    it('uses the container picked for the link over matching by name', () => {
        expect(resolveContainerStats({ name: 'Immich', containerName: 'immich_server' }, stats)?.name).toBe('immich_server');
        expect(resolveContainerStats({ name: 'Sonarr', containerName: 'IMMICH_SERVER' }, stats)?.name).toBe('immich_server');
    });

    it('shows nothing for a link marked as not a container', () => {
        expect(resolveContainerStats({ name: 'Sonarr', containerName: NO_CONTAINER }, stats)).toBeNull();
    });

    it('finds the service for a swarm task name saved before the docker proxies were used', () => {
        const swarm = [stat('sonarr_sonarr')];

        expect(resolveContainerStats({ name: 'Sonarr', containerName: 'sonarr_sonarr.1.k3j9x0abcdefghijklmnopqrs' }, swarm)?.name).toBe('sonarr_sonarr');
    });

    it('shows nothing while the picked container is not running', () => {
        expect(resolveContainerStats({ name: 'Sonarr', containerName: 'grafana' }, stats)).toBeNull();
    });

    it('matches by name when no container is picked', () => {
        expect(resolveContainerStats({ name: 'Sonarr', containerName: null }, stats)?.name).toBe('sonarr');
        expect(resolveContainerStats({ name: 'Sonarr', containerName: '' }, stats)?.name).toBe('sonarr');
        expect(resolveContainerStats({ name: 'Immich' }, stats)).toBeNull();
    });
});

describe('assignedContainerNames', () => {
    const stats = [stat('sonarr_sonarr'), stat('immich_server'), stat('immich_redis')];

    it('collects containers picked for or matched by other links', () => {
        const links = [
            { identifier: 'a', name: 'Sonarr', containerName: null },
            { identifier: 'b', name: 'Immich', containerName: 'immich_server' },
            { identifier: 'c', name: 'Google', containerName: NO_CONTAINER },
            { identifier: 'd', name: 'Redis', containerName: 'immich_redis' }
        ];

        expect([...assignedContainerNames(links, stats, 'd')].sort()).toEqual(['immich_server', 'sonarr_sonarr']);
    });
});

describe('formatBytes', () => {
    it('shows megabytes below a gigabyte and gigabytes above', () => {
        expect(formatBytes(412 * 1048576)).toBe('412 MB');
        expect(formatBytes(1.5 * 1024 * 1048576)).toBe('1.5 GB');
        expect(formatBytes(0)).toBe('0 MB');
    });
});
