import { readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import {
  validSimulationPoint,
  type SimulationPoint,
} from '../tracking/simulation-state.js';

export type ControlledSimulationRoute = {
  waypoints: SimulationPoint[];
  vehicle: 'bike' | 'car' | 'boat';
};

/** Read only the approved account key and movement points. Passwords are never returned. */
export function parseControlledSimulationRoutes(text: string) {
  const routes = new Map<string, ControlledSimulationRoute>();
  for (const line of text.split(/\r?\n/)) {
    const cells = line.split('|').map((cell) => cell.trim());
    if (cells.length < 6 || !cells[2]) continue;
    const label = cells[1],
      location = cells[4];
    let email = cells[2].toLowerCase();
    // Resolve the confirmed spelling variants for cyclo rows only; never change credentials.
    if (/^xích lô/iu.test(label))
      email = email
        .replace(/@gmailcom$/, '@gmail.com')
        .replace(/(?<!@)gmail\.com$/, '@gmail.com');
    if (!email.includes('@')) continue;
    const waypoints = [
      ...location.matchAll(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/g),
    ].map((match) => ({ lat: Number(match[1]), lng: Number(match[2]) }));
    if (waypoints.length < 1) continue;
    if (
      waypoints.length > 30 ||
      waypoints.some((point) => !validSimulationPoint(point))
    )
      throw new Error('Cấu hình điểm di chuyển không hợp lệ');
    if (routes.has(email)) throw new Error('Cấu hình tài khoản bị trùng');
    routes.set(email, {
      waypoints,
      vehicle: /đường thủy|du thuyền/iu.test(location + ' ' + label)
        ? 'boat'
        : /xích lô/iu.test(label)
          ? 'bike'
          : 'car',
    });
  }
  return routes;
}

export function loadControlledSimulationRoutes() {
  const file = join(
    homedir(),
    '.local/share/loca-controlled-accounts/user-table-2026-11-19.txt',
  );
  const stat = statSync(file);
  if (stat.mode & 0o077 || stat.size > 1024 * 1024)
    throw new Error('Nguồn cấu hình phải là file riêng của chủ hệ thống');
  return parseControlledSimulationRoutes(readFileSync(file, 'utf8'));
}
