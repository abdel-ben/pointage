import { describe, it, expect } from 'vitest';
import { dateKey, mondayOf, weekDays, totals, teamTotals, fromRows, attendanceRow, setStatus, togglePaid,
         isWorked, removeWorker, updateWorker, payDays, weekCsv, historyGroups, projectName, addProject, projectWorkers, attachWorker, detachWorker, projectSummary,
         totalsWorkers, historyProjectFilter } from './logic.js';

const ali = { id: 'a', name: 'Ali', rate: 200 };
const said = { id: 's', name: 'Saïd', rate: 150 };
const villa = { id: 'v', name: 'Villa', workerIds: ['a', 's'] };
const sample = () => ({
  workers: [ali, said],
  projects: [villa],
  attendance: {
    'a|2026-12-14': { status: 'full', paid: true, rate: 200, project: 'v' },
    'a|2026-12-15': { status: 'half', paid: false, rate: 200, project: 'v' },
    'a|2026-12-16': { status: 'absent', paid: false, rate: 200, project: 'v' },
    'a|2026-12-07': { status: 'full', paid: false, rate: 180, project: 'v' }, // previous week, old rate
    'a|2026-12-20': { status: 'off', paid: false, rate: 200, project: 'v' },     // Sunday, rest day
    's|2026-12-14': { status: 'full', paid: false, rate: 150, project: 'v' },
  },
});
// Two projects: Ali works at the school on the 15th
const twoProjects = () => {
  const data = addProject(sample(), { id: 's2', name: 'École' });
  data.attendance['a|2026-12-15'] = { ...data.attendance['a|2026-12-15'], project: 's2' };
  return data;
};
const week = weekDays(new Date(2026, 11, 14)).map(x => x.key);

describe('weeks', () => {
  it('Monday of the week, Sunday included', () => {
    expect(dateKey(mondayOf(new Date(2026, 11, 20)))).toBe('2026-12-14'); // Sunday
    expect(dateKey(mondayOf(new Date(2026, 11, 14)))).toBe('2026-12-14'); // Monday
    expect(dateKey(mondayOf(new Date(2027, 0, 1)))).toBe('2026-12-28');   // across the new year
  });
  it('7 days from Monday to Sunday', () => {
    expect(week).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']);
  });
});

describe('totals', () => {
  it('week: full day + half day, absence and rest day count 0', () => {
    expect(totals(sample().attendance, 'a', week)).toEqual({ days: 1.5, owed: 300, paid: 200, remaining: 100 });
  });
  it('all weeks, each day at its own rate', () => {
    expect(totals(sample().attendance, 'a', null)).toEqual({ days: 2.5, owed: 480, paid: 200, remaining: 280 });
  });
  it('team total', () => {
    expect(teamTotals(sample())).toEqual({ days: 3.5, owed: 630, paid: 200, remaining: 430 });
  });
});

describe('database rows ↔ memory', () => {
  it('Supabase rows → memory', () => {
    const data = fromRows([{ id: 'a', name: 'Ali', daily_rate: '200.00' }],
      [{ worker_id: 'a', day: '2026-12-14', status: 'half', paid: true, daily_rate: '200.00', project_id: 'v' }],
      [{ id: 'v', name: 'Villa', created_at: '2026-12-01' }, { id: 'e', name: 'École' }],
      [{ project_id: 'v', worker_id: 'a' }]);
    expect(data).toEqual({ workers: [{ id: 'a', name: 'Ali', rate: 200 }],
                           projects: [{ id: 'v', name: 'Villa', workerIds: ['a'] }, { id: 'e', name: 'École', workerIds: [] }],
                           attendance: { 'a|2026-12-14': { status: 'half', paid: true, rate: 200, project: 'v' } } });
  });
  it('attendance day → Supabase row', () => {
    expect(attendanceRow('a', '2026-12-14', { status: 'full', paid: false, rate: 200, project: 'v' }, new Date('2026-12-15T10:00:00Z')))
      .toEqual({ worker_id: 'a', day: '2026-12-14', project_id: 'v', status: 'full', paid: false, daily_rate: 200,
                 updated_at: '2026-12-15T10:00:00.000Z' });
  });
});

describe('changes', () => {
  it('new status: takes the current rate, unpaid', () => {
    expect(setStatus(sample(), said, '2026-12-15', 'half', 'v').attendance['s|2026-12-15'])
      .toEqual({ status: 'half', paid: false, rate: 150, project: 'v' });
  });
  it('tapping the same status again clears the day', () => {
    expect(setStatus(sample(), ali, '2026-12-15', 'half', 'v').attendance['a|2026-12-15']).toBeUndefined();
  });
  it('switching to absent removes the payment, the day keeps its rate', () => {
    expect(setStatus(sample(), ali, '2026-12-14', 'absent', 'v').attendance['a|2026-12-14'])
      .toEqual({ status: 'absent', paid: false, rate: 200, project: 'v' });
    expect(setStatus(sample(), ali, '2026-12-14', 'half', 'v').attendance['a|2026-12-14'])
      .toEqual({ status: 'half', paid: true, rate: 200, project: 'v' });
  });
  it('switching to off (rest day) removes the payment', () => {
    expect(setStatus(sample(), ali, '2026-12-14', 'off', 'v').attendance['a|2026-12-14'])
      .toEqual({ status: 'off', paid: false, rate: 200, project: 'v' });
    expect(setStatus(sample(), ali, '2026-12-20', 'off', 'v').attendance['a|2026-12-20']).toBeUndefined();
  });
  it('worked statuses: full and half only', () => {
    expect(['full', 'half', 'absent', 'off', undefined].map(isWorked)).toEqual([true, true, false, false, false]);
  });
  it('day recorded under another project: tapping a status moves it to the selected project (not cleared)', () => {
    const data = addProject(sample(), { id: 's2', name: 'École' });
    expect(setStatus(data, ali, '2026-12-14', 'full', 's2').attendance['a|2026-12-14'])
      .toEqual({ status: 'full', paid: true, rate: 200, project: 's2' });
    expect(setStatus(data, ali, '2026-12-15', 'full', 's2').attendance['a|2026-12-15'])
      .toEqual({ status: 'full', paid: false, rate: 200, project: 's2' });
  });
  it('does not mutate the original object', () => {
    const data = sample(); setStatus(data, ali, '2026-12-14', 'absent', 'v');
    expect(data.attendance['a|2026-12-14'].status).toBe('full');
  });
  it('paid: toggles, impossible for an absence or an empty day', () => {
    expect(togglePaid(sample(), 'a', '2026-12-15').attendance['a|2026-12-15'].paid).toBe(true);
    expect(togglePaid(sample(), 'a', '2026-12-14').attendance['a|2026-12-14'].paid).toBe(false);
    expect(togglePaid(sample(), 'a', '2026-12-16')).toBeNull();
    expect(togglePaid(sample(), 'a', '2026-12-17')).toBeNull();
    expect(togglePaid(sample(), 'a', '2026-12-20')).toBeNull(); // off
  });
  it('changing the rate: only unpaid days follow', () => {
    const data = updateWorker(sample(), 'a', 'Ali B.', 250);
    expect(data.workers[0]).toEqual({ id: 'a', name: 'Ali B.', rate: 250 });
    expect(data.attendance['a|2026-12-14'].rate).toBe(200); // paid
    expect(data.attendance['a|2026-12-15'].rate).toBe(250);
    expect(data.attendance['a|2026-12-07'].rate).toBe(250);
    expect(data.attendance['s|2026-12-14'].rate).toBe(150); // another worker
  });
  it('empty name: the old one is kept', () => {
    expect(updateWorker(sample(), 'a', '', 200).workers[0].name).toBe('Ali');
  });
  it('paying the week: worked days only', () => {
    const data = payDays(sample(), 'a', week);
    expect(data.attendance['a|2026-12-15'].paid).toBe(true);
    expect(data.attendance['a|2026-12-16'].paid).toBe(false);
    expect(data.attendance['a|2026-12-20'].paid).toBe(false); // off
    expect(data.attendance['a|2026-12-07'].paid).toBe(false);
  });
  it('removing a worker and their days', () => {
    const data = removeWorker(sample(), 'a');
    expect(data.workers).toEqual([said]);
    expect(Object.keys(data.attendance)).toEqual(['s|2026-12-14']);
    expect(data.projects).toEqual([{ ...villa, workerIds: ['s'] }]); // no longer attached anywhere
  });
  it('updating a worker keeps the projects', () => {
    expect(updateWorker(sample(), 'a', 'Ali', 250).projects).toEqual([villa]);
  });
});

describe('projects', () => {
  it('adding a project (no worker yet), finding its name', () => {
    const data = addProject(sample(), { id: 's2', name: 'École' });
    expect(data.projects.map(p => p.name)).toEqual(['Villa', 'École']);
    expect(data.projects[1].workerIds).toEqual([]);
    expect(projectName(data, 's2')).toBe('École');
    expect(projectName(data, 'x')).toBe('');
    expect(sample().projects).toHaveLength(1); // no mutation
  });
  it('a worker can be attached to several projects; detaching keeps the days', () => {
    let data = attachWorker(twoProjects(), 's2', 'a');
    expect(projectWorkers(data, 's2')).toEqual([ali]);
    expect(projectWorkers(data, 'v')).toEqual([ali, said]);
    expect(attachWorker(data, 's2', 'a').projects[1].workerIds).toEqual(['a']); // no duplicate
    data = detachWorker(data, 'v', 'a');
    expect(projectWorkers(data, 'v')).toEqual([said]);
    expect(data.attendance['a|2026-12-14'].project).toBe('v');
    expect(projectWorkers(data, 'unknown')).toEqual([]);
  });
  it('project summary: workers, present on the day (on this project only), remaining owed', () => {
    const data = twoProjects();
    expect(projectSummary(data, 'v', '2026-12-14')).toEqual({ workers: 2, present: 2, remaining: 330 });
    expect(projectSummary(data, 'v', '2026-12-15')).toEqual({ workers: 2, present: 0, remaining: 330 }); // Ali is at the school
    expect(projectSummary(data, 's2', '2026-12-15')).toEqual({ workers: 0, present: 1, remaining: 100 });
    expect(projectSummary(data, 'v', '2026-12-16')).toEqual({ workers: 2, present: 0, remaining: 330 }); // absent
    expect(projectSummary(data, 'v', '2026-12-20')).toEqual({ workers: 2, present: 0, remaining: 330 }); // off
  });
  it('totals filtered by project', () => {
    const data = twoProjects();
    expect(totals(data.attendance, 'a', week, 'v')).toEqual({ days: 1, owed: 200, paid: 200, remaining: 0 });
    expect(totals(data.attendance, 'a', week, 's2')).toEqual({ days: 0.5, owed: 100, paid: 0, remaining: 100 });
    expect(totals(data.attendance, 'a', week, null)).toEqual({ days: 1.5, owed: 300, paid: 200, remaining: 100 });
    expect(teamTotals(data, 's2')).toEqual({ days: 0.5, owed: 100, paid: 0, remaining: 100 });
    expect(teamTotals(data, 'v')).toEqual({ days: 3, owed: 530, paid: 200, remaining: 330 });
  });
});

describe('export', () => {
  it('week CSV', () => {
    const csv = weekCsv(sample(), weekDays(new Date(2026, 11, 14)));
    const lines = csv.slice(1).split('\r\n');
    expect(csv[0]).toBe('﻿');
    expect(lines).toHaveLength(3);
    expect(lines[1].split(';').slice(0, 9)).toEqual(['"Ali"', '200', 'C payé', '½', 'A', '', '', '', 'R']);
    expect(lines[1].split(';').slice(-4)).toEqual(['1,5', '300', '200', '100']);
  });
  it('week CSV with several projects: each cell names the day\'s project', () => {
    const lines = weekCsv(twoProjects(), weekDays(new Date(2026, 11, 14))).slice(1).split('\r\n');
    expect(lines[1].split(';').slice(2, 5)).toEqual(['"C payé · Villa"', '"½ · École"', '"A · Villa"']);
    expect(lines[1].split(';').slice(-4)).toEqual(['1,5', '300', '200', '100']);
  });
});

describe('history', () => {
  it('groups by day, "Aujourd\'hui", attendance / worker labels', () => {
    const rows = [
      { id: 3, at: new Date(2026, 11, 15, 9, 5).toISOString(), entity: 'attendance', action: 'insert', day: '2026-12-14', detail: 'Journée' },
      { id: 2, at: new Date(2026, 11, 15, 8, 0).toISOString(), entity: 'worker', action: 'insert', day: null, detail: 'Ajout' },
      { id: 1, at: new Date(2026, 11, 13, 18, 30).toISOString(), entity: 'attendance', action: 'delete', day: '2026-12-13', detail: 'Effacé' },
    ];
    const g = historyGroups(rows, '2026-12-15');
    expect(g.map(x => [x.day, x.items.map(i => i.id)])).toEqual([['2026-12-15', [3, 2]], ['2026-12-13', [1]]]);
    expect(g[0].label).toBe('Aujourd\'hui');
    expect(g[1].label).toBe('dimanche 13 décembre 2026');
    expect(g[0].items[0]).toMatchObject({ time: '09:05', what: 'Pointage du lun. 14 déc.' });
    expect(g[0].items[1].what).toBe('Personne');
  });
});

describe('project views', () => {
  it('totals workers: the team, plus detached workers who still have days on the project', () => {
    const data = twoProjects();
    expect(totalsWorkers(data, 'v')).toEqual([ali, said]);
    expect(totalsWorkers(data, 's2')).toEqual([ali]);                         // not attached, but has a day there
    expect(totalsWorkers(detachWorker(data, 'v', 's'), 'v')).toEqual([ali, said]); // detached, days kept
    expect(totalsWorkers(attachWorker(data, 's2', 's'), 's2')).toEqual([ali, said]); // workers' order
    expect(totalsWorkers(data, 'unknown')).toEqual([]);
  });
  it('history filter: project rows, days moved away, project-less rows of the team', () => {
    const data = twoProjects();
    expect(historyProjectFilter(data, 'v')).toBe('project_id.eq.v,old_project_id.eq.v,and(project_id.is.null,worker_id.in.(a,s))');
    expect(historyProjectFilter(data, 's2')).toBe('project_id.eq.s2,old_project_id.eq.s2'); // empty team
    expect(historyProjectFilter(data, 'unknown')).toBe(null);
  });
});
