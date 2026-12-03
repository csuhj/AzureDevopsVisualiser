import { SprintIteration } from './azure-devops.model';
import { sprintLoadSummary } from './azure-devops-api-work-item-data-source';

function sprint(label: string, start: Date): SprintIteration {
  return { path: `Proj\\${label}`, label, name: label, start, finish: start };
}

describe('sprintLoadSummary', () => {
  const sprint180 = sprint('Sprint 180', new Date(2026, 10, 2));
  const sprint181 = sprint('Team A\\Sprint 181', new Date(2026, 10, 16));

  it('lists the sprints oldest first, then the project and options', () => {
    expect(
      sprintLoadSummary({
        project: ' Proj ',
        sprints: [sprint181, sprint180],
        typeScope: 'storiesAndBugs',
        overrunDays: 7,
      }),
    ).toEqual({
      source: 'Azure DevOps',
      label: 'Sprint 180, Team A\\Sprint 181',
      details: ['Proj', 'stories and bugs', '+7 days after the last sprint'],
    });
  });

  it('words a single sprint and day, and leaves out a zero overrun', () => {
    const one = sprintLoadSummary({
      project: 'Proj',
      sprints: [sprint180],
      typeScope: 'all',
      overrunDays: 1,
    });
    expect(one.details).toEqual(['Proj', 'all work item types', '+1 day after the sprint']);
    const none = sprintLoadSummary({
      project: 'Proj',
      sprints: [sprint180],
      typeScope: 'all',
      overrunDays: 0,
    });
    expect(none.details).toEqual(['Proj', 'all work item types']);
  });
});
