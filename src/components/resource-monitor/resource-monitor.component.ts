import { Component, computed, input, Signal } from '@angular/core';
import { IStatModel } from '../../services/stats-service/types/stat-model.type';
import { INodeStats } from '../../services/stats-service/types/node-stats.type';

@Component({
    selector: 'resource-monitor',
    templateUrl: './resource-monitor.component.html',
    styleUrls: ['./resource-monitor.component.scss'],
    standalone: false
})
export class ResourceMonitorComponent {

    public allStats = input<Array<IStatModel> | undefined>([]);
    public nodes = input<Array<INodeStats> | undefined>([]);

    public stats: Signal<IStatModel | null> = computed(() => this.aggregateStats(this.allStats()));
    public nodeStats: Signal<Array<INodeStats>> = computed(() => this.nodes() ?? []);

    public bytesToGigaBytes(valueInBytes: number): number {
        return Math.round((valueInBytes / 1000000000) * 100) / 100;
    }

    public roundToTwoDecmalPoints(valueInBytes: number): number {
        return Math.round((valueInBytes) * 100) / 100;
    }

    public clampPercentage(value: number | undefined): number {
        return Math.min(100, Math.max(0, this.roundToTwoDecmalPoints(value ?? 0)));
    }

    public cpuNodeTitle(node: INodeStats): string {
        return `${this.nodeName(node)}: CPU ${this.clampPercentage(node.cpuUsage?.percentage)}%`;
    }

    public memoryNodeTitle(node: INodeStats): string {
        const used = this.bytesToGigaBytes(node.memoryUsage?.used ?? 0);
        const total = this.bytesToGigaBytes(node.memoryUsage?.total ?? 0);
        const percentage = this.clampPercentage(node.memoryUsage?.percentage);

        return `${this.nodeName(node)}: Memory ${used} GiB / ${total} GiB (${percentage}%)`;
    }

    private nodeName(node: INodeStats): string {
        return node.name?.trim() || 'node';
    }

    private aggregateStats(statsArray: Array<IStatModel> | undefined): IStatModel | null {
        const validStats = statsArray?.filter((stat) => stat !== null && stat !== undefined) ?? [];

        if (validStats.length === 0) {
            return null;
        }

        const memoryUsed = this.sum(validStats.map((stat) => stat.memoryUsage?.used));
        const memoryTotal = this.maximum(validStats.map((stat) => stat.memoryUsage?.total));
        const diskTotal = this.maximum(validStats.map((stat) => stat.diskUsage?.total));
        const diskUsed = this.maximum(validStats.map((stat) => stat.diskUsage?.used));

        return {
            cpuUsage: {
                percentage: Math.min(this.sum(validStats.map((stat) => stat.cpuUsage?.percentage)), 100),
                total: this.sum(validStats.map((stat) => stat.cpuUsage?.total)),
                used: this.sum(validStats.map((stat) => stat.cpuUsage?.used))
            },
            memoryUsage: {
                percentage: memoryTotal > 0
                    ? (memoryUsed / memoryTotal) * 100
                    : this.sum(validStats.map((stat) => stat.memoryUsage?.percentage)),
                total: memoryTotal,
                used: memoryUsed
            },
            diskUsage: {
                percentage: diskTotal > 0
                    ? (diskUsed / diskTotal) * 100
                    : this.maximum(validStats.map((stat) => stat.diskUsage?.percentage)),
                total: diskTotal,
                used: diskUsed
            },
            name: 'server'
        };
    }

    private sum(values: Array<number | undefined>): number {
        return values.reduce<number>((total, value) => total + (value ?? 0), 0);
    }

    private maximum(values: Array<number | undefined>): number {
        return values.reduce<number>((maximum, value) => Math.max(maximum, value ?? 0), 0);
    }
}
