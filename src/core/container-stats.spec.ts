import { findContainerStats, formatBytes } from './container-stats';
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

describe('formatBytes', () => {
    it('shows megabytes below a gigabyte and gigabytes above', () => {
        expect(formatBytes(412 * 1048576)).toBe('412 MB');
        expect(formatBytes(1.5 * 1024 * 1048576)).toBe('1.5 GB');
        expect(formatBytes(0)).toBe('0 MB');
    });
});
