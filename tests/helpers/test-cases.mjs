import test from 'node:test';

export function testCases(name, cases) {
  test(name, async () => {
    const failures = [];
    for (const [label, check] of cases) {
      try {
        await check();
      } catch (error) {
        failures.push(new Error(label, { cause: error }));
      }
    }
    if (failures.length) {
      const failedCases = failures.map(error => error.message).join(' / ');
      throw new AggregateError(failures, failedCases);
    }
  });
}
