// A host page whose security policy forbids outside requests will never allow one: don't retry.
let blocked = false;
addEventListener("securitypolicyviolation", (event) => {
  if (event.effectiveDirective === "connect-src") blocked = true;
});

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

async function read(url, timeout) {
  const response = await fetch(url, { signal: AbortSignal.timeout(timeout) });
  if (response.ok) return await response.json();
  const error = new Error(`HTTP ${response.status}`);
  // A refusal (a used-up quota, a bad request) won't change on retry.
  error.final = response.status < 500;
  throw error;
}

export async function getJson(
  url,
  { tries = 3, timeout = 15000, turn = (task) => task(), pause = 800 } = {}
) {
  try {
    return await turn(() => read(url, timeout));
  } catch (error) {
    // The policy event arrives just after the failure.
    await wait(0);
    if (blocked || error.final || tries <= 1) throw error;
    await wait(pause);
    return await getJson(url, {
      tries: tries - 1,
      timeout,
      turn,
      pause: pause + 800
    });
  }
}
