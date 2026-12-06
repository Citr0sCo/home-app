import { IPlexSession } from './types/plex-session.type';

/**
 * How far past the last report a playing session is moved forward. If no
 * update arrives for longer than this, the backend or Plex is probably not
 * reporting, so the bar stops rather than drifting on.
 */
export const MAX_ESTIMATE_MILLISECONDS = 2 * 60 * 1000;

/**
 * Moves a playing session forward by the time since its position was
 * reported, so the bar keeps moving between polls. Paused sessions and live
 * TV are left as reported.
 */
export const estimatePlexSession = (session: IPlexSession, reportedAt: number, now: number): IPlexSession => {
    if (session.state !== 'playing' || session.isLiveTv || !(session.duration > 0)) {
        return session;
    }

    const elapsed = Math.min(Math.max(now - reportedAt, 0), MAX_ESTIMATE_MILLISECONDS);
    const viewOffset = Math.min((session.viewOffset ?? 0) + elapsed, session.duration);

    return {
        ...session,
        viewOffset,
        progressPercentage: Math.round((viewOffset / session.duration) * 1000) / 10
    };
};
