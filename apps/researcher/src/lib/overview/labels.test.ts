import {chooseLabels} from './labels';

// Which circles carry their name (spec of 2026-12-14): the largest first, at
// most nine, none overlapping another or the edge; every circle still names
// itself on hover and on keyboard focus.

const circle = (name: string, x: number, y: number, r: number) => ({
  name,
  x,
  y,
  r,
});
const options = {max: 9, width: 520, height: 290, charWidth: 6.3};

describe('the labels on the map', () => {
  it('go to the largest circles first, at most nine', () => {
    const circles = Array.from({length: 12}, (_, i) =>
      circle(`P${i}`, 30 + i * 40, 150, 12 - i * 0.5)
    );
    const labels = chooseLabels(circles, options);
    expect(labels.length).toBeLessThanOrEqual(9);
    expect(labels[0].name).toBe('P0');
  });

  it('never overlap', () => {
    const labels = chooseLabels(
      [
        circle('Java', 200, 150, 20),
        circle('Jawa Tengah', 205, 150, 10),
        circle('Bali', 260, 160, 12),
      ],
      options
    );
    expect(labels.map(l => l.name)).toEqual(['Java', 'Bali']);
  });

  it('stay inside the map', () => {
    expect(
      chooseLabels([circle('Nanggroe Aceh Darussalam', 4, 100, 6)], options)
    ).toEqual([]);
  });
});
