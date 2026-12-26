const { chromium } = require(process.env.PLAYWRIGHT_CORE || "playwright-core");
const assert = require("node:assert/strict"),
  fs = require("fs"),
  esbuild = require("esbuild");
(async () => {
  const bundle = await esbuild.build({
    define: { "process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID": '"offline-test"' },
    bundle: true,
    write: false,
    outdir: "out",
    jsx: "automatic",
    stdin: {
      resolveDir: process.cwd(),
      loader: "jsx",
      contents: `
import React from 'react';
import {createRoot} from 'react-dom/client';
import App from './src/app/(app)/planner/page';
createRoot(document.getElementById("root")).render(<App/>);`,
    },
    plugins: [
      {
        name: "fake",
        setup(build) {
          build.onResolve(
            {
              filter:
                /^(next\/navigation|firebase\/database|@\/lib\/rtdb|@\/contexts\/(auth|planner)-provider|@\/hooks\/use-toast)$/,
            },
            () => ({ path: "fake", namespace: "fake" }),
          );
          build.onLoad({ filter: /.*/, namespace: "fake" }, () => ({
            resolveDir: process.cwd(),
            contents: `
import React from 'react';
const date='2026-12-23', users=['Rinu Sam','Aparna M R','Mujeeb'].map((name,i)=>({id:i?'u'+i:'boss',name}));
const plannerEvents=['DPR verification','Recruitment sheet','JMS submission','Leave tracker','Gate pass renewal','Site visit planning','PPE stock check','Invoice review','Job record entry'].map((title,i)=>({
 title,category:['HR','Store','Routine'][i%3],time:(9+i+'').padStart(2,'0')+':00',id:'PL-104'+i,creatorId:i===5?'other':'boss',userId:i===4?'boss':i===1?'u2':'u1',frequency:'once',date,
 completionDates:i>=7?{[date]:date}:{},completionTimes:i>=7?{[date]:'2026-12-23T10:05:00Z'}:{},instanceStatuses:{[date]:i>=7?'Completed':i<4?'In Progress':'Not Started'}}));
let comments={a:{id:'a',eventId:'t0',userId:'boss',date:'2026-12-15T10:24:00Z',text:'update the status'}};
window.extra=()=>{comments={...comments,b:{...comments.a,id:'b',date:date+'T13:00:00Z',text:'Second reply'}};window.refresh(x=>x+1)};
export const usePlanner=()=>{const [v,set]=React.useState(0);window.refresh=set;return {plannerEvents,dailyPlannerComments:[{day:date,id:date+'_u1',comments}],getExpandedPlannerEvents:(start,end,id)=>plannerEvents.filter(e=>e.userId===id).map(event=>({event,eventDate:new Date(date+"T12:00:00")}))}};
const params=new URLSearchParams(window.testScope);if(window.testScope)plannerEvents[4].userId="u1";
export const useSearchParams=()=>params,useRouter=()=>({push:()=>{}});
users[0].role='Admin';export const useAuth=()=>({users:[users[2],users[1],users[0]],user:users[0],getVisibleUsers:()=>users}),useToast=()=>({toast:()=>{}});
let i=0;export const auth={},ref=()=>null,rtdb={},push=()=>({key:'new'+(++i)}),update=async(_,changes)=>{if(window.fail)throw Error();window.saved=changes};
`,
          }));
        },
      },
    ],
  });
  const styles =
    (
      await require("postcss")([
        require("tailwindcss")({ config: "./tailwind.config.ts" }),
      ]).process(fs.readFileSync("src/app/globals.css", "utf8"), {
        from: "src/app/globals.css",
      })
    ).css + fs.readFileSync("src/app/workspace.css", "utf8");
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const p = await browser.newPage({ viewport: { width: 1536, height: 960 } });
    p.on("pageerror", (e) => console.log(e.message));
    p.setDefaultTimeout(4000);
    await p.clock.setFixedTime(new Date("2026-12-23T06:00:00Z"));
    await p.setContent(
      "<style>" +
        styles +
        bundle.outputFiles.find((x) => x.path.endsWith(".css")).text +
        '</style><body data-portal-theme="main"><div id="root" class="portal-content p-4"></div>',
    );
    await p.addScriptTag({
      content: bundle.outputFiles.find((x) => x.path.endsWith(".js")).text,
    });
    const click = (name) => p.getByRole("button", { name }).first().click();

    await p.getByText("Project planning").waitFor();
    const snap = async () => {
      await p.waitForTimeout(100);
    };
    await snap("reg");
    const team = p.locator("aside button");
    assert.match(await team.nth(0).innerText(), /^All team members/);
    assert.equal(await team.nth(0).locator("span").first().textContent(), "7");
    assert.match(await team.nth(1).innerText(), /^Rinu Sam/);
    assert.equal(await team.first().getAttribute("aria-pressed"), "true");
    assert.equal(
      await p
        .getByRole("button", { name: /Open work/ })
        .getAttribute("aria-pressed"),
      "true",
    );
    assert.equal(await p.locator("tbody tr").count(), 7);
    await team.nth(1).click();
    assert.equal(await p.locator("tbody tr").count(), 1);
    await team.first().click();
    assert.equal(await p.locator("tbody tr").count(), 7);
    await p.locator('nav[aria-label="Task lists"] button').first().click();
    assert.equal(await p.locator("tbody tr").count(), 9);
    await p.getByLabel("My tasks", { exact: true }).check();
    assert.equal(await p.locator("tbody tr").count(), 1);
    await p.getByLabel("My tasks", { exact: true }).uncheck();
    await p.getByRole("button", { name: "Team", exact: true }).click();
    await p
      .getByRole("button", { name: /Aparna M R/ })
      .first()
      .click();
    await snap("team");
    assert.equal(await p.locator("tbody tr").count(), 7);
    await click("Calendar");
    await snap("cal");
    assert.equal(await p.locator('button[aria-label^="Reply to"]').count(), 9);
    await click("Month");
    await snap("month");
    await click("+ 6 more");
    await click("Week");
    await p.getByRole("button", { name: "Day", exact: true }).click();
    await p.setViewportSize({ width: 390, height: 844 });
    await snap("mobile");
    assert.equal(await p.evaluate(() => document.body.scrollWidth), 390);
    await p.getByRole("button", { name: "Register", exact: true }).click();
    await snap("mreg");
    assert.equal(await team.first().getAttribute("aria-pressed"), "true");
    const tab = await browser.newPage();
    tab.setDefaultTimeout(4000);
    await tab.clock.setFixedTime(new Date("2026-12-23T06:00:00Z"));
    await tab.setContent('<div id="root"></div>');
    await tab.evaluate(() => {
      window.testScope = "userId=all";
    });
    await tab.addScriptTag({
      content: bundle.outputFiles.find((x) => x.path.endsWith(".js")).text,
    });
    const teamButton = tab.getByRole("button", { name: "Team", exact: true });
    const checkTeam = async () => {
      assert.equal(await teamButton.getAttribute("aria-expanded"), "true");
      const list = tab.locator("aside button");
      assert.equal(
        await list.first().locator("span").first().textContent(),
        "7",
      );
      assert.equal(await list.first().getAttribute("aria-pressed"), "true");
      assert.equal(
        await list.nth(1).locator("span").first().textContent(),
        "0",
      );
      assert.equal(await tab.locator("tbody tr").count(), 7);
      await list.nth(1).click();
      await tab.getByText("No tasks match these filters.").waitFor();
    };
    await checkTeam();
    await teamButton.click();
    await teamButton.click();
    await checkTeam();
    console.log("passed");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e.message.slice(0, 500));
  process.exitCode = 1;
});
