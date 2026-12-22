const base = process.env.BASE_URL ?? 'http://localhost:3000';
let failures = 0;

function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
  if (!ok) console.log(`      expected ${JSON.stringify(expected)}\n      received ${JSON.stringify(actual)}`);
}

async function get(path) {
  const response = await fetch(base + path);
  return { status: response.status, body: await response.json() };
}

const summary = ({ status, body }) => ({
  status,
  level: body.level,
  offices: body.offices?.map((o) => [o.name, o.latitude, o.longitude]).sort(),
});

try {
  for (const [pincode, count] of [['560001', 9], ['110001', 23], ['791001', 49]]) {
    const { status, body } = await get(`/pincodes/${pincode}/offices`);
    check(`${pincode} offices: count ${count}`, [status, body.count, body.offices?.length], [200, count, count]);
  }
  check('560001 location: one HO', summary(await get('/pincodes/560001/location')), {
    status: 200,
    level: 'HO',
    offices: [['Bengaluru G.P.O.', 12.971599, 77.594563]],
  });
  check('110001 location: two HOs', summary(await get('/pincodes/110001/location')), {
    status: 200,
    level: 'HO',
    offices: [
      ['New Delhi GPO', 28.626806, 77.20663],
      ['Sansad Marg HO', 28.6225833, 77.2127222],
    ],
  });
  check('999999: unknown pincode', (await get('/pincodes/999999/location')).status, 404);
  check('abc: invalid pincode', (await get('/pincodes/abc/location')).status, 400);
} catch (error) {
  failures++;
  console.error(`Could not reach ${base}. Is the server running? (${error.message})`);
}

console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
process.exitCode = failures === 0 ? 0 : 1;
