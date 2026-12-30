import { expect, test } from 'bun:test';
import { outputName, svgName } from '../../src/app/names.ts';

test('the known ending is replaced by the target\'s', () => {
  expect(outputName('kitchen.json', 'simpledraw', 'sweethome3d')).toBe('kitchen.sh3d');
  expect(outputName('House.gridsnap.json', 'gridsnap', 'ofp')).toBe('House.ofp.json');
  expect(outputName('house.ofp.json', 'ofp', 'gridsnap')).toBe('house.gridsnap.json');
  expect(outputName('kitchen.json', 'simpledraw', 'ofp')).toBe('kitchen.ofp.json');
  expect(outputName('02-open-plan-flat.ofp.json', 'ofp', 'opencalque')).toBe('02-open-plan-flat.opencalque');
  expect(outputName('house.opencalque', 'opencalque', 'simpledraw')).toBe('house.json');
  expect(outputName('Home.sh3d', 'sweethome3d', 'ofp')).toBe('Home.ofp.json');
  expect(outputName('plan.ofp.json', 'ofp', 'simpledraw')).toBe('plan.json');
});

test('stripping is case-insensitive', () => {
  expect(outputName('PLAN.OFP.JSON', 'ofp', 'opencalque')).toBe('PLAN.opencalque');
  expect(outputName('Kitchen.JSON', 'simpledraw', 'sweethome3d')).toBe('Kitchen.sh3d');
});

test('on a collision the target key goes before the ending, case-insensitively', () => {
  expect(outputName('plan.json', 'ofp', 'simpledraw')).toBe('plan.simpledraw.json');
  expect(outputName('Plan.JSON', 'ofp', 'simpledraw')).toBe('Plan.simpledraw.json');
  expect(outputName('plan.opencalque', 'opencalque', 'opencalque')).toBe('plan.opencalque.opencalque');
});

test('an empty base becomes plan', () => {
  expect(outputName('.json', 'simpledraw', 'ofp')).toBe('plan.ofp.json');
  expect(outputName('.sh3d', 'sweethome3d', 'ofp')).toBe('plan.ofp.json');
  expect(outputName('', 'ofp', 'opencalque')).toBe('plan.opencalque');
});

test('a name with no known ending keeps its whole name as the base', () => {
  expect(outputName('drawing', 'simpledraw', 'ofp')).toBe('drawing.ofp.json');
});

test('Download SVG name', () => {
  expect(svgName('03-two-levels.ofp.json')).toBe('03-two-levels.svg');
  expect(svgName('x.json')).toBe('x.svg');
  expect(svgName('.ofp.json')).toBe('plan.svg');
});
