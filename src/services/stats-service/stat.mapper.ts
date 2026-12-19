import { IStatResponse } from './types/stat.response';
import { INodeStats } from './types/node-stats.type';

export class StatMapper {

    public static map(response: any): IStatResponse {
        const mapped: IStatResponse = {
            stats: response.Stats.map((stat: any) => {
                return {
                    name: stat.Name,
                    cpuUsage: {
                        percentage: stat.CpuUsage?.Percentage,
                        total: stat.CpuUsage?.Total,
                        used: stat.CpuUsage?.Used
                    },
                    memoryUsage: {
                        percentage: stat.MemoryUsage?.Percentage,
                        total: stat.MemoryUsage?.Total,
                        used: stat.MemoryUsage?.Used
                    },
                    diskUsage: {
                        percentage: stat.DiskUsage?.Percentage,
                        total: stat.DiskUsage?.Total,
                        used: stat.DiskUsage?.Used
                    }
                };
            })
        };

        if (Array.isArray(response.Nodes)) {
            mapped.nodes = response.Nodes.map((node: any): INodeStats => ({
                name: node.Name ?? '',
                cpuUsage: {
                    percentage: node.CpuUsage?.Percentage ?? 0,
                    total: node.CpuUsage?.Total ?? 0,
                    used: node.CpuUsage?.Used ?? 0
                },
                memoryUsage: {
                    percentage: node.MemoryUsage?.Percentage ?? 0,
                    total: node.MemoryUsage?.Total ?? 0,
                    used: node.MemoryUsage?.Used ?? 0
                }
            }));
        }

        return mapped;
    }
}