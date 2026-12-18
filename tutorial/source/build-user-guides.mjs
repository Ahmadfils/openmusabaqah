#!/usr/bin/env node
// Build the user-focused OpenMusabaqa guides (EN / FR / SW) from real app screenshots.
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..', '..');
const shotDir = resolve(root, 'tutorial', 'screenshots');
const outDir = resolve(root, 'tutorial');
const profileDir = resolve(here, '.chrome-profile-guide');

const img = (name) => `../images/guide/${name}.jpg`;
const esc = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const CSS = `
  :root{
    --teal-950:#042f2e; --teal-900:#063d3a; --teal-800:#0b5450; --teal-700:#0f766e;
    --teal-500:#14b8a6; --gold:#d4a017; --gold-soft:#f0c34a; --cream:#f7f1e3; --line:#dcd3bf;
    --ink:#12211f; --muted:#5d6d69;
  }
  *{box-sizing:border-box;}
  html,body{margin:0;padding:0;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
  body{font-family:"Segoe UI",Tahoma,Arial,sans-serif;color:var(--ink);font-size:9.2pt;line-height:1.42;}
  @page{size:A4;margin:0;}
  .page{position:relative;width:210mm;height:296.6mm;overflow:hidden;page-break-after:always;break-after:page;background:#fbf8f0;}
  .page:last-child{page-break-after:auto;break-after:auto;}
  .page-inner{position:absolute;inset:0;padding:13mm 14mm 13mm 14mm;display:flex;flex-direction:column;}
  .page.dark{background:var(--teal-950);color:#fff;}
  .top-strip{display:flex;align-items:center;justify-content:space-between;font-size:7.2pt;letter-spacing:.16em;text-transform:uppercase;color:var(--teal-700);font-weight:700;margin-bottom:3mm;flex:0 0 auto;}
  .dark .top-strip{color:rgba(245,233,207,.62);}
  .top-strip .brand{display:flex;align-items:center;gap:2mm;}
  .mark{display:inline-block;width:4.5mm;height:4.5mm;border-radius:1.2mm;background:linear-gradient(135deg,var(--gold),#8f6a08);}
  .footer{position:absolute;left:14mm;right:14mm;bottom:6mm;display:flex;justify-content:space-between;align-items:center;font-size:7pt;letter-spacing:.12em;text-transform:uppercase;color:#8b958f;border-top:.4mm solid var(--line);padding-top:2.4mm;}
  .dark .footer{color:rgba(245,233,207,.5);border-color:rgba(255,255,255,.12);}
  h1,h2,h3,h4{margin:0;font-family:Georgia,"Times New Roman",serif;color:var(--teal-950);letter-spacing:-.01em;}
  h2.chapter{font-size:19.5pt;line-height:1.07;margin:0 0 1.2mm;}
  h3{font-size:11pt;margin:2.6mm 0 1.2mm;color:var(--teal-800);}
  h4{font-size:9.5pt;margin:2mm 0 .8mm;color:var(--teal-800);font-family:"Segoe UI",Tahoma,Arial,sans-serif;}
  p{margin:0 0 1.9mm;}
  .lead{font-size:9.5pt;line-height:1.42;color:#324340;margin-bottom:2.4mm;}
  .eyebrow{font-size:7.4pt;font-weight:800;letter-spacing:.24em;text-transform:uppercase;color:var(--gold);margin-bottom:1.6mm;}
  .chapter-head{display:flex;gap:4.5mm;align-items:flex-start;border-bottom:.6mm solid var(--line);padding-bottom:2.4mm;margin-bottom:2.8mm;flex:0 0 auto;}
  .chapter-num{flex:0 0 auto;width:14.5mm;height:14.5mm;border-radius:3.6mm;background:linear-gradient(135deg,var(--teal-700),var(--teal-900));color:#fff;display:flex;align-items:center;justify-content:center;font:800 12pt Georgia,serif;box-shadow:0 2mm 5mm rgba(4,47,46,.22);}
  .chapter-head .ch-text{flex:1;min-width:0;}
  .chapter-head .kicker{font-size:7.1pt;font-weight:800;letter-spacing:.2em;text-transform:uppercase;color:var(--teal-700);margin-bottom:1.1mm;}
  .cols-2{display:grid;grid-template-columns:1fr 1fr;gap:4mm;}
  .cols-3{display:grid;grid-template-columns:repeat(3,1fr);gap:3.2mm;}
  .card{background:#fff;border:.35mm solid var(--line);border-radius:3mm;padding:2.8mm;box-shadow:0 1mm 2.5mm rgba(20,40,36,.05);}
  .card.tint{background:linear-gradient(160deg,#fffdf8,#f4efe2);}
  .card h4{margin-top:0;}
  .card p:last-child,.card ul:last-child{margin-bottom:0;}
  ul,ol{margin:0 0 1.6mm;padding-left:4.4mm;}
  li{margin-bottom:.55mm;}
  .steps{counter-reset:step;list-style:none;padding:0;margin:0 0 1.8mm;}
  .steps>li{counter-increment:step;position:relative;padding-left:8.2mm;margin-bottom:1.55mm;}
  .steps>li::before{content:counter(step);position:absolute;left:0;top:.1mm;width:5.5mm;height:5.5mm;border-radius:50%;background:var(--teal-700);color:#fff;font:700 8pt "Segoe UI",sans-serif;display:flex;align-items:center;justify-content:center;}
  .steps>li strong{color:var(--teal-950);}
  .callout{border-radius:3mm;padding:2.2mm 2.8mm;margin:1.8mm 0;border-left:1.4mm solid var(--teal-500);background:#edf8f5;font-size:8.3pt;}
  .callout.warn{border-left-color:#d97706;background:#fff6e5;}
  .callout.gold{border-left-color:var(--gold);background:#fdf6e4;}
  .callout.good{border-left-color:#059669;background:#ecfdf5;}
  .callout b{color:var(--teal-950);}
  .callout p:last-child{margin-bottom:0;}
  .tag{display:inline-block;padding:.55mm 2mm;border-radius:99mm;font-size:6.9pt;font-weight:800;letter-spacing:.1em;text-transform:uppercase;background:#e6f4f1;color:var(--teal-800);border:.25mm solid #bfe1da;}
  .tag.gold{background:#fbf0d4;color:#7a5a06;border-color:#ecd28f;}
  code{font-family:"Consolas","SFMono-Regular",Menlo,monospace;font-size:8.1pt;background:#eef3f1;border:.25mm solid #d7e3df;border-radius:1.4mm;padding:.15mm 1.1mm;color:#0b4a45;}
  table{width:100%;border-collapse:collapse;margin:1.2mm 0 2mm;font-size:8pt;}
  th{background:var(--teal-900);color:#fff;text-align:left;padding:1.35mm 2mm;font-size:6.9pt;letter-spacing:.08em;text-transform:uppercase;font-weight:700;}
  td{padding:1.3mm 2mm;border-bottom:.25mm solid var(--line);vertical-align:top;}
  tr:nth-child(even) td{background:#f6f2e8;}
  th:first-child{border-top-left-radius:1.8mm;} th:last-child{border-top-right-radius:1.8mm;}
  .figure{margin:0;}
  .figure img{display:block;width:100%;border-radius:2.8mm;border:.35mm solid rgba(6,61,58,.2);box-shadow:0 1.5mm 4mm rgba(4,47,46,.13);}
  .figure img.crop{height:108mm;object-fit:cover;object-position:top left;}
  .figure img.crop-lg{height:120mm;object-fit:cover;object-position:top left;}
  .figure img.crop-md{height:90mm;object-fit:cover;object-position:top left;}
  .figure img.crop-sm{height:78mm;object-fit:cover;object-position:top left;}
  .figure figcaption{font-size:7pt;color:var(--muted);margin-top:1.4mm;font-style:italic;line-height:1.35;}
  .figs-2{display:grid;grid-template-columns:1fr 1fr;gap:3.5mm;margin-top:2mm;}
  .side{display:grid;grid-template-columns:1.02fr .98fr;gap:4.5mm;align-items:start;margin-top:1mm;}
  .side.wide-right{grid-template-columns:.9fr 1.1fr;}
  .side.wide-left{grid-template-columns:1.12fr .88fr;}
  .stack{display:flex;flex-direction:column;gap:2mm;}
  .img-cover{width:100%;height:100%;object-fit:cover;display:block;}
  .cover-overlay{position:absolute;inset:0;background:linear-gradient(105deg,rgba(2,26,24,.96) 0%,rgba(4,47,46,.88) 46%,rgba(4,47,46,.42) 76%,rgba(4,47,46,.2) 100%);}
  .cover-content{position:relative;z-index:2;height:100%;padding:22mm 18mm 18mm;display:flex;flex-direction:column;color:#fff;}
  .cover-kicker{font-size:8pt;font-weight:800;letter-spacing:.32em;text-transform:uppercase;color:var(--gold-soft);}
  .cover-title{font-family:Georgia,serif;font-size:41pt;line-height:1.02;margin:6mm 0 0;color:#fff;max-width:150mm;text-shadow:0 2mm 8mm rgba(0,0,0,.35);}
  .cover-title span{color:var(--gold-soft);}
  .cover-sub{font-size:12pt;line-height:1.5;color:#e9f5f1;max-width:125mm;margin-top:5mm;}
  .cover-meta{margin-top:auto;display:flex;justify-content:space-between;align-items:flex-end;border-top:.5mm solid rgba(255,255,255,.18);padding-top:5mm;font-size:8.4pt;letter-spacing:.06em;color:#d9ebe5;}
  .cover-pill{display:inline-flex;align-items:center;gap:2mm;border:.35mm solid rgba(212,160,23,.55);background:rgba(4,47,46,.55);border-radius:99mm;padding:1.6mm 3.4mm;font-size:8pt;font-weight:700;color:#f6dc95;margin-top:6mm;width:max-content;}
  .lang-badge{position:absolute;top:16mm;right:16mm;z-index:3;border:.35mm solid rgba(212,160,23,.6);background:rgba(4,47,46,.7);color:#f6dc95;border-radius:99mm;padding:1.8mm 4mm;font-size:8.4pt;font-weight:800;letter-spacing:.14em;text-transform:uppercase;}
  .note-box{background:linear-gradient(135deg,var(--teal-950),var(--teal-800));color:#e8f5f1;border-radius:3.5mm;padding:3.2mm 3.8mm;margin:2.2mm 0;font-size:8.4pt;}
  .note-box h4{color:var(--gold-soft);margin-top:0;}
  .note-box p:last-child{margin-bottom:0;}
  .flow{display:flex;align-items:stretch;gap:1.8mm;margin:2mm 0 3mm;}
  .flow .node{flex:1;background:#fff;border:.35mm solid var(--line);border-radius:2.6mm;padding:1.8mm 1.6mm;text-align:center;font-size:7.1pt;line-height:1.28;}
  .flow .node b{display:block;font-size:8.1pt;color:var(--teal-900);margin-bottom:.5mm;}
  .flow .arrow{align-self:center;color:var(--gold);font-weight:900;font-size:11pt;}
  .toc{display:grid;grid-template-columns:1fr 1fr;gap:1.3mm 6mm;font-size:8.4pt;margin-bottom:1.5mm;}
  .toc .item{display:flex;align-items:baseline;gap:2mm;border-bottom:.25mm dotted #c9c0ac;padding-bottom:.95mm;}
  .toc .num{font-weight:800;color:var(--gold);font-family:Georgia,serif;min-width:6mm;}
  .toc .title{flex:1;color:var(--teal-950);font-weight:600;}
  .toc .pg{color:var(--muted);font-size:7.9pt;}
  .checklist{list-style:none;padding:0;margin:0;}
  .checklist li{position:relative;padding-left:6mm;margin-bottom:1.25mm;font-size:8.3pt;}
  .checklist li::before{content:"";position:absolute;left:0;top:.5mm;width:3.4mm;height:3.4mm;border-radius:.9mm;border:.45mm solid var(--teal-700);background:#e5f4f0;}
  .small{font-size:7.9pt;color:var(--muted);}
  .spacer{flex:1;}
  .pill-row{display:flex;gap:2mm;flex-wrap:wrap;margin:1.6mm 0;}
  .ui-label{font-weight:700;color:var(--teal-800);}
  .chapter-ribbon{display:inline-block;background:var(--gold);color:#2b2003;font-weight:800;font-size:7.8pt;letter-spacing:.14em;text-transform:uppercase;padding:1.2mm 2.8mm;border-radius:1.5mm;margin-bottom:1.8mm;}
`;

const SHOTS = {
    home: img('app-home'),
    signup: img('app-org-signup'),
    login: img('app-login'),
    setup: img('app-admin-setup'),
    groups: img('app-admin-groups'),
    judges: img('app-admin-judges'),
    questions: img('app-admin-questions'),
    participants: img('app-admin-participants'),
    adminLive: img('app-admin-live-active'),
    adminLiveIdle: img('app-admin-live'),
    register: img('app-register'),
    liveGate: img('app-live-gate'),
    stageBatches: img('app-live-stage-batches'),
    stageJudging: img('app-live-stage-judging'),
    judge: img('app-judge-console'),
    mushaf: img('app-judge-mushaf'),
    judgeGroups: img('app-judge-content-groups'),
    judgeQuestions: img('app-judge-content-questions'),
    leaderboard: img('app-leaderboard'),
    results: img('app-results'),
};

const T = {
    EN: {
        code: 'EN', lang: 'en', file: 'OpenMusabaqah-User-Guide-EN.pdf',
        docTitle: 'OpenMusabaqa — User Guide (English)',
        cover: {
            kicker: 'OpenMusabaqa · User Guide',
            title: 'Run your <span>Musabaqa</span> with calm and clarity',
            sub: 'A step-by-step visual guide for organizations, judges, participants, stage hosts and audiences — built from the real application screens.',
            pill: 'English · User edition 2026',
            metaLeft: 'OpenMusabaqa', metaLeftSub: 'Quran competition platform',
            metaRight: 'For organizations, judges & participants', metaRightSub: 'Contains 19 real application screenshots',
        },
        strip: 'OpenMusabaqa User Guide',
        footer: 'OpenMusabaqa · User Guide',
        tocTitle: 'Start here',
        tocHeading: 'One platform, four calm views',
        tocLead: 'OpenMusabaqa brings organizers, judges, stage hosts, participants and audiences into one shared space. Follow this guide in order to prepare a competition, then keep it beside you on competition day.',
        lifecycle: [
            ['Organization', 'Create your workspace'], ['Competition', 'Rules, groups & criteria'], ['People', 'Judges & participants'],
            ['Questions', 'Batches of ayahs'], ['Live turn', 'Pick batch, judge'], ['Results', 'Leaderboard & photos'],
        ],
        rolesHeading: 'Who uses which screen',
        roles: [
            ['Organizer (Admin)', '/admin', 'Creates the competition, groups, questions, judges and participants; controls the live stage and monitors scores.'],
            ['Judge', '/judge', 'Reads the passage, opens the Mushaf, adjusts scores and submits independently. Can also add participants and manage content if granted access.'],
            ['Stage host', '/live/…', 'Shows available batch numbers on the venue screen and reveals the participant’s batch.'],
            ['Participant', '/register/…', 'Registers through the public form with optional passport photo, birthday and country.'],
            ['Audience', '/results & /leaderboard/…', 'Finds competitions, follows the leaderboard and watches the live stage with the 6-character code.'],
        ],
        tocLabel: 'Contents',
        toc: [
            ['01', 'Create your organization', 'p. 3'], ['02', 'Sign in & meet your workspace', 'p. 4'],
            ['03', 'Groups & judge accounts', 'p. 5'], ['04', 'Questions & batches', 'p. 6'],
            ['05', 'Participants & public registration', 'p. 7'], ['06', 'Control the live stage', 'p. 8'],
            ['07', 'Run a live turn on stage', 'p. 9'], ['08', 'Judge console & scoring', 'p. 10'],
            ['09', 'Judge content management', 'p. 11'], ['10', 'The Mushaf reader', 'p. 12'],
            ['11', 'Leaderboards & public pages', 'p. 13'], ['12', 'Competition-day checklist', 'p. 14'],
        ],
        p2NoteTitle: 'Not sure where to start?',
        p2Note: 'Read chapters 1–6 before the event to prepare your workspace. Keep chapters 7–12 open on competition day for the live stage, judging, Mushaf reading and results.',
        pages: {
            signup: {
                n: '01', kicker: 'Getting started', title: 'Create your organization',
                lead: 'Every organization gets its own warm workspace. The account you create here becomes the organization administrator who manages competitions, judges and public pages.',
                img: [SHOTS.signup, 'The organization signup page: organization details and the administrator account.'],
                steps: [
                    '<strong>Open the homepage</strong> and choose <span class="ui-label">Start Musabaqa</span>, or go directly to <code>/signup</code>.',
                    '<strong>Fill in the organization</strong>: name, email, phone, address, country and city. Country is searchable and starts on Burundi; city placeholder is Bujumbura and phone example is +257 69 123 456.',
                    '<strong>Create the administrator account</strong>: display name, optional username (auto-generated if left blank), password and confirmation.',
                    '<strong>Submit the form.</strong> OpenMusabaqa creates the organization and sends a verification email if email delivery is configured.',
                    '<strong>Verify your email</strong> using the link in the message, then sign in. If no mail arrives, use “Resend verification email” on the sign-in page.',
                ],
                callout: '<b>Good to know:</b> use a permanent organization email and a strong password. The administrator account is also a staff account and can open the Judge console from the dashboard.',
            },
            workspace: {
                n: '02', kicker: 'Orientation', title: 'Sign in & meet your workspace',
                lead: 'Administrators and judges use the same sign-in page. After login, administrators land on the organization dashboard where every part of the competition is one click away.',
                img: [SHOTS.login, 'The shared sign-in page for administrators and judges.'],
                img2: [SHOTS.setup, 'Competition Setup: identity, visibility, scoring criteria and public links.'],
                steps: [
                    '<strong>Sign in</strong> with your username and password. Forgot your password? Use “Forgot password?” to receive a reset link.',
                    '<strong>Pick the competition</strong> from the selector at the top. Choose <span class="ui-label">New competition</span> to create another one.',
                    '<strong>Use the tabs</strong>: <b>Setup</b>, <b>Groups</b>, <b>Questions</b>, <b>Participants</b>, <b>Judges</b> and <b>Live stage</b>.',
                    '<strong>Open the competition Setup</strong> to set the name, public slug, status, description, leaderboard visibility, fixed or percent scoring, theme color and public registration switches.',
                    '<strong>Add scoring criteria</strong> such as Tajweed and Memorization. Judges start at full marks; deductions use red buttons and restorations use green buttons.',
                    '<strong>Share the links</strong> at the bottom: public registration form, leaderboard and the staff live stage.',
                ],
                callout: '<b>Photo visibility:</b> Setup includes “Show participant photos on leaderboards”. Untick it if your organization prefers initials only on public leaderboards. Saved photos remain available to staff.',
            },
            groupsJudges: {
                n: '03', kicker: 'People & levels', title: 'Groups & judge accounts',
                lead: 'Groups divide participants by Juzu, age or level; judges are the staff who score independently. Both are managed from the same dashboard.',
                img: [SHOTS.groups, 'Groups tab: create categories and see participants and questions per group.'],
                img2: [SHOTS.judges, 'Judges tab: create judge credentials, assign them to the competition and control content access.'],
                steps: [
                    '<strong>Groups:</strong> enter a name (for example <code>JUZU 30</code> or <code>LEVEL 2</code>), optional description, then press <span class="ui-label">Add group</span>. Edit or delete with the pencil and bin icons.',
                    '<strong>Judges:</strong> open the Judges tab, enter the display name and optional username, password, email and phone. Leave username/password blank to let OpenMusabaqa generate them.',
                    '<strong>Assign the judge</strong> to this competition (keep “Assign to this competition” ticked) and press <span class="ui-label">Create judge</span>. Copy and share the credentials privately.',
                    '<strong>Grant extra access if needed:</strong> use <span class="ui-label">Grant content</span> so a judge can also manage groups and questions, or <span class="ui-label">Unassign</span> to remove them from the competition.',
                    '<strong>Deactivate or reset</strong> a judge from the row actions when access should stop or credentials need to change.',
                ],
                callout: '<b>Independence matters:</b> each assigned active judge has one score per participant and submits separately. A turn closes when all active judges submit, or when the administrator closes it manually.',
            },
            questions: {
                n: '04', kicker: 'Content', title: 'Questions & batches',
                lead: 'A batch is a small set of questions shown together to the judges for one turn. On stage, participants choose a batch number from the unused batches of their group.',
                img: [SHOTS.questions, 'Questions & batches tab: choose a group, add ayah ranges to a batch, and track used or available batches.'],
                steps: [
                    '<strong>Choose the group</strong> at the top right of Questions & batches (for example JUZU 3).',
                    '<strong>Set the batch number</strong>, difficulty and surah, then choose the start ayah and end ayah.',
                    '<strong>Press <span class="ui-label">Add to batch</span></strong> to append another passage to the same batch, or <span class="ui-label">Add &amp; next batch</span> to save and advance to the next batch number.',
                    '<strong>Search and filter</strong> the list by surah name or batch. Each card shows the passages inside and whether the batch is available, used or locked.',
                    '<strong>Export</strong> the full question list with the Excel or PDF buttons. PDFs are formatted for printing and include batch headers.',
                    '<strong>Printable flow:</strong> batches marked used cannot be selected again for new turns; edit or delete with row icons before the event starts.',
                ],
                callout: '<b>Prepare enough batches:</b> create at least as many batches as participants in each group, plus spare batches, so every participant has a fresh choice on stage.',
            },
            participants: {
                n: '05', kicker: 'Registration', title: 'Participants & public registration',
                lead: 'Organizers can add participants directly in the workspace, or share the public registration link. Each participant gets a reference code; passport photo and birthday details stay attached to their record.',
                img: [SHOTS.register, 'Public registration form: photo, identity, birthday, searchable country (Burundi default), group and guardian/contact details.'],
                img2: [SHOTS.participants, 'Admin Participants tab: add or approve participants, upload photos and export the list.'],
                steps: [
                    '<strong>Share the registration link</strong> from Setup (<code>/register/&lt;slug&gt;</code>). It only accepts entries while public registration and “Registration currently open” are enabled.',
                    '<strong>Participant fills the form:</strong> full name, optional passport photo (compressed automatically), birthday in <code>DD/MM/YYYY</code> (slashes are inserted while typing), searchable country defaulting to Burundi, city (placeholder Bujumbura), phone (example +257 69 123 456) and desired group.',
                    '<strong>Organizer adds directly:</strong> in Participants tab fill the same details and choose status Approved to make the participant immediately available on stage.',
                    '<strong>Manage photos:</strong> upload or replace a photo with the pencil action; download a photo from the row for certificates; delete removes the record.',
                    '<strong>Filter and export:</strong> search by name or identifier, filter by group, status or judged state, then export Excel or PDF with larger readable fonts.',
                ],
                callout: '<b>Photo storage is optional:</b> if photo storage is not configured, registrations still succeed without a photo. Participants without photos show a branded initials avatar everywhere.',
            },
            liveControl: {
                n: '06', kicker: 'Competition day', title: 'Control the live stage',
                lead: 'The Live stage tab is the organizer’s control room. You put one participant on stage, follow judge progress, and close or reset the turn.',
                img: [SHOTS.adminLive, 'Admin Live stage tab with an active participant and judge progress.'],
                img2: [SHOTS.liveGate, 'Public viewers enter the 6-character stage code before watching read-only.'],
                steps: [
                    '<strong>Open Live stage</strong> in the admin dashboard. The panel shows the status, the active participant, submitted judges and available batches.',
                    '<strong>Select an approved, not-judged participant</strong> from the dropdown and press <span class="ui-label">Set active</span>. The venue screen now shows the unused batch numbers for that participant’s group.',
                    '<strong>Optional override:</strong> if the stage host needs help, choose a batch in “Assign a batch” and press <span class="ui-label">Assign</span> to start judging immediately.',
                    '<strong>Share the public stage code</strong> shown under Public stage access. Press <span class="ui-label">Regenerate</span> to replace a leaked code; viewers with the old code must enter the new one.',
                    '<strong>Close stage &amp; mark judged</strong> when a turn must finish early; judges who have not submitted are skipped. <span class="ui-label">Reset stage</span> clears the active participant and batch without closing.',
                ],
                callout: '<b>After completion:</b> the judge scoring screen resets to “Session inactive” while the Mushaf stays open, and the venue stage displays “Waiting for Questions” until the next participant is activated.',
            },
            liveFlow: {
                n: '07', kicker: 'Venue screen', title: 'Run a live turn on stage',
                lead: 'The venue screen is designed for projection: large batch tiles, large chosen number and calm judge progress. Staff keep their signed-in control view; the audience uses the read-only code view.',
                img: [SHOTS.stageBatches, 'Venue stage waiting for batch selection: only unused batches from the participant’s group are shown.'],
                img2: [SHOTS.stageJudging, 'Venue stage while judging: selected batch number and how many judges still need to submit.'],
                steps: [
                    '<strong>Activate the participant</strong> in the admin Live stage tab. The stage shows their group and the available batch numbers.',
                    '<strong>The participant chooses a number</strong> on stage; the host taps that number in the staff stage view. The turn moves to <span class="ui-label">Judging in progress</span>.',
                    '<strong>Judges receive the passage</strong> in their console for the chosen batch. The venue screen shows the batch number and waits for judges to submit.',
                    '<strong>Automatic finish:</strong> when every active judge submits, the turn completes, the batch is marked used, the participant becomes judged and the stage returns to waiting.',
                    '<strong>Next participant:</strong> admin activates the next approved participant. The leaderboard updates automatically from the submitted scores.',
                ],
                callout: '<b>Read-only audience access:</b> public viewers open <code>/live/&lt;slug&gt;</code>, enter the stage code once and watch the same stage screen without seeing scoring controls or judge names.',
            },
            judgeScoring: {
                n: '08', kicker: 'Judging', title: 'Judge console & scoring',
                lead: 'The judge console keeps the current passage, the Mushaf and the score table together. Scores start at full marks; each judge works independently and may update their own submission until the turn closes.',
                img: [SHOTS.judge, 'Judge scoring console: turn control, current recitation, batches and the compact Score Control panel.'],
                steps: [
                    '<strong>Sign in</strong> with the judge credentials created by the administrator (<code>/judge</code>). Use the COMPETITION and GROUP selectors at the top to filter.',
                    '<strong>Read the current recitation:</strong> the reference header stays fixed while the ayah list scrolls underneath; use Previous/Next surah to move between passages in the batch.',
                    '<strong>Open the Mushaf</strong> with the button in the header or the reference block to read the passage in the Madinah Mushaf, zoom and navigate pages.',
                    '<strong>Enter the score:</strong> red buttons deduct −0.5 or −1 from a criterion; green restores +0.5. The calculated total updates instantly; use <span class="ui-label">Reset to full</span> to start over.',
                    '<strong>Add optional notes</strong> and press <span class="ui-label">Submit score</span>. Submitting again replaces your previous score for that criterion, never another judge’s score.',
                    '<strong>Turn Control:</strong> judges can also set the active participant, tap a batch tile to show its passage, or add/edit participants using the Add participant button.',
                ],
                callout: '<b>Visibility:</b> each judge sees only their own entry and aggregate info; all active judges must submit before the turn completes automatically. The administrator can close a turn manually when needed.',
            },
            judgeContent: {
                n: '09', kicker: 'Shared content tools', title: 'Judge content management',
                lead: 'When the administrator grants content access to a judge, the Content tab appears beside Scoring. It offers the same groups and questions tools as the organizer dashboard.',
                img: [SHOTS.judgeGroups, 'Content → Groups: create or edit the participant categories for the event.'],
                img2: [SHOTS.judgeQuestions, 'Content → Questions: add batches, search passages and export question lists.'],
                steps: [
                    '<strong>Ask the organizer</strong> to press <span class="ui-label">Grant content</span> in the Judges tab if you need to prepare groups or questions.',
                    '<strong>Open the Content tab</strong> at the top of the judge console, then switch between <b>Groups</b> and <b>Questions</b>.',
                    '<strong>Create groups</strong> with a clear name and optional description; counts update after saving.',
                    '<strong>Create batches</strong> by choosing group, batch number, surah and ayah range, then Add to batch or Add &amp; next batch.',
                    '<strong>Keep batches fresh</strong> before competition day: available batches are selectable on stage, used batches are locked.',
                ],
                callout: '<b>Access is controlled by the organizer:</b> without content permission the Content tab is hidden. Score submission remains personal and independent in all cases.',
            },
            mushaf: {
                n: '10', kicker: 'Reading the passage', title: 'The Mushaf reader',
                lead: 'The built-in Mushaf reader opens the exact passage for the active batch in the 604-page Madinah Mushaf. Only signed-in users can load pages, and every page is verified before display.',
                img: [SHOTS.mushaf, 'Mushaf reader with the current passage, zoom toolbar, page navigation and the docked score panel.'],
                steps: [
                    '<strong>Open the Mushaf</strong> from the judge console. The reader jumps to the first page covering the current passage and highlights the reference.',
                    '<strong>Navigate pages</strong> with the floating previous/next arrows, touch swipe or keyboard arrows; use the page indicator (for example 568 / 604) to jump directly by page, surah, juz or hizb.',
                    '<strong>Zoom</strong> from 75% to 300% with the toolbar buttons. Use fit/reset to return to the full page view.',
                    '<strong>Score while reading:</strong> the docked Score panel keeps red/green score controls and Submit score beside the page; press <span class="ui-label">Back to question</span> to return.',
                    '<strong>Offline reading:</strong> pages you open are cached in the browser (Saved for offline). The badge shows Online or Offline; download pages while connected before relying on them offline.',
                ],
                callout: '<b>Session safe:</b> when a turn finishes, the score panel shows “Session inactive” and the open Mushaf remains available for reading until you close it.',
            },
            leaderboard: {
                n: '11', kicker: 'Results', title: 'Leaderboards & public pages',
                lead: 'Results become public as soon as scores are submitted and visibility is public. Participants appear with their photo when available, or a clean initials avatar when no photo is stored.',
                img: [SHOTS.leaderboard, 'Public leaderboard: groups, ranks, participant photos or initials and scores.'],
                img2: [SHOTS.results, 'Public results page listing published competitions from verified organizations.'],
                steps: [
                    '<strong>Set leaderboard visibility</strong> in Setup: Public shows names and points; other options limit what the public can see.',
                    '<strong>Control photos</strong> with “Show participant photos on leaderboards”. When off, the leaderboard shows initials avatars only.',
                    '<strong>Share the leaderboard link</strong> from Setup (<code>/leaderboard/&lt;slug&gt;</code>). Visitors can switch groups and refresh for updated scores.',
                    '<strong>Public results page:</strong> visitors discover published competitions at <code>/results</code> and the homepage “Find a competition”.',
                    '<strong>Staff always see more:</strong> admins and judges can view photos, download them and export participant lists even when public photos are hidden.',
                ],
                callout: '<b>Fair by design:</b> the leaderboard is computed from active judge submissions; removed or reopened turns are excluded, and ordering is derived from stored score timestamps, not browser refresh time.',
            },
            checklist: {
                n: '12', kicker: 'Ready for the event', title: 'Competition-day checklist',
                lead: 'A calm event is prepared in advance. Use this checklist the day before and on competition morning, then keep the live stage tab open during the turns.',
                columns: [
                    ['Before the event', [
                        'Organization verified and administrator can sign in.',
                        'Competition Setup saved: scoring criteria, visibility, registration and photos choice.',
                        'Groups created with clear names and levels.',
                        'Judges created, assigned and credentials shared privately.',
                        'Questions organised into enough batches per group.',
                        'Participants registered with correct birthdays and groups; photos uploaded for certificates.',
                        'Leaderboard and registration links shared with participants and audience.',
                    ]],
                    ['On competition day', [
                        'Open the Live stage tab as organizer and open the venue screen on the projector.',
                        'Share the 6-character stage code with public viewers if they should follow live.',
                        'Judges signed in, competition and group selected, Mushaf pages downloaded for offline safety.',
                        'Activate one participant at a time; confirm the chosen batch on stage.',
                        'Watch judge progress; close manually only if a judge is unavailable.',
                        'Confirm the stage returns to Waiting for Questions and choose the next participant.',
                        'After the last turn, verify the leaderboard and download photos needed for certificates.',
                    ]],
                ],
                quickTitle: 'Quick page reference',
                quickRows: [
                    ['Organization signup', '/signup'], ['Sign in (all staff)', '/login'], ['Organizer dashboard', '/admin'],
                    ['Judge console', '/judge'], ['Public registration', '/register/<competition>'], ['Public live stage', '/live/<competition>'],
                    ['Public leaderboard', '/leaderboard/<competition>'], ['Competition directory', '/results'],
                ],
                closingTitle: 'If something looks stuck',
                closing: [
                    'Ask every active judge to refresh the judge console; the workspace reloads the current passage from the server.',
                    'If a judge cannot submit, the organizer can press Close stage & mark judged to finish the turn.',
                    'If a photo does not appear, check Setup’s leaderboard photo switch and confirm the participant has an uploaded photo.',
                    'If a page is not cached in the Mushaf reader, reconnect and reopen it before going offline.',
                ],
            },
        },
    },

    FR: {
        code: 'FR', lang: 'fr', file: 'OpenMusabaqah-User-Guide-FR.pdf',
        docTitle: 'OpenMusabaqa — Guide de l’utilisateur (Français)',
        cover: {
            kicker: 'OpenMusabaqa · Guide de l’utilisateur',
            title: 'Organisez votre <span>Musabaqa</span> en toute sérénité',
            sub: 'Un guide visuel étape par étape pour les organisations, les juges, les participants, les hôtes de scène et le public — réalisé à partir des vrais écrans de l’application.',
            pill: 'Français · Édition utilisateur 2026',
            metaLeft: 'OpenMusabaqa', metaLeftSub: 'Plateforme de concours de Coran',
            metaRight: 'Pour les organisations, juges et participants', metaRightSub: 'Contient 19 captures réelles de l’application',
        },
        strip: 'Guide utilisateur OpenMusabaqa',
        footer: 'OpenMusabaqa · Guide utilisateur',
        tocTitle: 'Commencer ici',
        tocHeading: 'Une plateforme, quatre espaces sereins',
        tocLead: 'OpenMusabaqa réunit les organisateurs, les juges, les hôtes de scène, les participants et le public dans un même espace. Suivez ce guide dans l’ordre pour préparer un concours, puis gardez-le à portée de main le jour de l’événement.',
        lifecycle: [
            ['Organisation', 'Créer votre espace'], ['Concours', 'Règles, groupes, critères'], ['Personnes', 'Juges et participants'],
            ['Questions', 'Lots de versets'], ['Tour en direct', 'Tirage, notation'], ['Résultats', 'Classement et photos'],
        ],
        rolesHeading: 'Qui utilise quel écran',
        roles: [
            ['Organisateur (Admin)', '/admin', 'Crée le concours, les groupes, les questions, les juges et les participants ; pilote la scène en direct et suit les notes.'],
            ['Juge', '/judge', 'Lit le passage, ouvre le Mushaf, ajuste les notes et valide indépendamment. Peut aussi ajouter des participants et gérer le contenu si l’accès lui est accordé.'],
            ['Hôte de scène', '/live/…', 'Affiche les numéros de lots disponibles sur grand écran et révèle le lot choisi par le participant.'],
            ['Participant', '/register/…', 'S’inscrit via le formulaire public avec photo d’identité facultative, date de naissance et pays.'],
            ['Public', '/results et /leaderboard/…', 'Trouve les concours, suit le classement et regarde la scène en direct avec le code de 6 caractères.'],
        ],
        tocLabel: 'Sommaire',
        toc: [
            ['01', 'Créer votre organisation', 'p. 3'], ['02', 'Connexion et espace de travail', 'p. 4'],
            ['03', 'Groupes et comptes juges', 'p. 5'], ['04', 'Questions et lots', 'p. 6'],
            ['05', 'Participants et inscription', 'p. 7'], ['06', 'Piloter la scène en direct', 'p. 8'],
            ['07', 'Dérouler un tour sur scène', 'p. 9'], ['08', 'Console juge et notation', 'p. 10'],
            ['09', 'Gestion de contenu par le juge', 'p. 11'], ['10', 'Le lecteur Mushaf', 'p. 12'],
            ['11', 'Classements et pages publiques', 'p. 13'], ['12', 'Liste de contrôle du jour J', 'p. 14'],
        ],
        p2NoteTitle: 'Vous ne savez pas par où commencer ?',
        p2Note: 'Lisez les chapitres 1 à 6 avant l’événement pour préparer votre espace. Gardez les chapitres 7 à 12 ouverts le jour J pour la scène en direct, la notation, le Mushaf et les résultats.',
        pages: {
            signup: {
                n: '01', kicker: 'Premiers pas', title: 'Créer votre organisation',
                lead: 'Chaque organisation dispose de son propre espace. Le compte créé ici devient l’administrateur de l’organisation qui gère les concours, les juges et les pages publiques.',
                img: [SHOTS.signup, 'Page d’inscription d’une organisation : informations de l’organisation et compte administrateur.'],
                steps: [
                    '<strong>Ouvrez la page d’accueil</strong> et choisissez <span class="ui-label">Start Musabaqa</span>, ou rendez-vous sur <code>/signup</code>.',
                    '<strong>Renseignez l’organisation</strong> : nom, e-mail, téléphone, adresse, pays et ville. Le pays est recherchable et commence sur Burundi ; la ville affiche Bujumbura et le téléphone +257 69 123 456 en exemple.',
                    '<strong>Créez le compte administrateur</strong> : nom affiché, nom d’utilisateur facultatif (généré automatiquement si vide), mot de passe et confirmation.',
                    '<strong>Validez le formulaire.</strong> OpenMusabaqa crée l’organisation et envoie un e-mail de vérification si l’envoi d’e-mails est configuré.',
                    '<strong>Vérifiez votre e-mail</strong> avec le lien reçu, puis connectez-vous. Sans e-mail, utilisez « Resend verification email » sur la page de connexion.',
                ],
                callout: '<b>Bon à savoir :</b> utilisez un e-mail d’organisation permanent et un mot de passe solide. Le compte administrateur est aussi un compte staff : il peut ouvrir la console juge depuis le tableau de bord.',
            },
            workspace: {
                n: '02', kicker: 'Orientation', title: 'Connexion et espace de travail',
                lead: 'Administrateurs et juges utilisent la même page de connexion. Après connexion, l’administrateur arrive sur le tableau de bord de l’organisation où chaque partie du concours est à un clic.',
                img: [SHOTS.login, 'Page de connexion commune aux administrateurs et aux juges.'],
                img2: [SHOTS.setup, 'Réglages du concours : identité, visibilité, critères de notation et liens publics.'],
                steps: [
                    '<strong>Connectez-vous</strong> avec votre nom d’utilisateur et votre mot de passe. Mot de passe oublié ? Utilisez « Forgot password? » pour recevoir un lien de réinitialisation.',
                    '<strong>Choisissez le concours</strong> dans le sélecteur en haut. Cliquez sur <span class="ui-label">New competition</span> pour en créer un autre.',
                    '<strong>Utilisez les onglets</strong> : <b>Setup</b>, <b>Groups</b>, <b>Questions</b>, <b>Participants</b>, <b>Judges</b> et <b>Live stage</b>.',
                    '<strong>Ouvrez Setup</strong> pour définir le nom, le slug public, le statut, la description, la visibilité du classement, le mode de points (fixes ou pourcentage), la couleur du thème et les options d’inscription publique.',
                    '<strong>Ajoutez les critères</strong> comme Tajweed et Mémorisation. Les juges partent du maximum ; les déductions sont rouges et les restaurations vertes.',
                    '<strong>Partagez les liens</strong> en bas : formulaire d’inscription publique, classement et scène en direct pour le staff.',
                ],
                callout: '<b>Visibilité des photos :</b> Setup contient « Show participant photos on leaderboards ». Décochez-le pour n’afficher que les initiales sur le classement public. Les photos restent disponibles pour le staff.',
            },
            groupsJudges: {
                n: '03', kicker: 'Personnes et niveaux', title: 'Groupes et comptes juges',
                lead: 'Les groupes répartissent les participants par Juzu, âge ou niveau ; les juges sont les membres du staff qui notent indépendamment. Les deux se gèrent depuis le même tableau de bord.',
                img: [SHOTS.groups, 'Onglet Groups : créez des catégories et voyez les participants et questions par groupe.'],
                img2: [SHOTS.judges, 'Onglet Judges : créez les identifiants juges, affectez-les au concours et gérez l’accès au contenu.'],
                steps: [
                    '<strong>Groupes :</strong> saisissez un nom (par exemple <code>JUZU 30</code> ou <code>LEVEL 2</code>), une description facultative, puis <span class="ui-label">Add group</span>. Modifiez ou supprimez avec les icônes crayon et corbeille.',
                    '<strong>Juges :</strong> ouvrez l’onglet Judges, saisissez le nom affiché et éventuellement le nom d’utilisateur, le mot de passe, l’e-mail et le téléphone. Laissez nom d’utilisateur/mot de passe vides pour les générer automatiquement.',
                    '<strong>Affectez le juge</strong> au concours (gardez « Assign to this competition » coché) puis cliquez sur <span class="ui-label">Create judge</span>. Transmettez les identifiants en privé.',
                    '<strong>Accès supplémentaire :</strong> cliquez sur <span class="ui-label">Grant content</span> pour que le juge gère aussi groupes et questions, ou sur <span class="ui-label">Unassign</span> pour le retirer du concours.',
                    '<strong>Désactivez ou réinitialisez</strong> un juge depuis les actions de sa ligne si l’accès doit cesser ou changer.',
                ],
                callout: '<b>L’indépendance est essentielle :</b> chaque juge actif affecté a une note par participant et valide séparément. Un tour se termine quand tous les juges actifs ont validé, ou quand l’administrateur le clôture manuellement.',
            },
            questions: {
                n: '04', kicker: 'Contenu', title: 'Questions et lots',
                lead: 'Un lot regroupe quelques questions affichées ensemble aux juges pendant un tour. Sur scène, le participant choisit un numéro parmi les lots non utilisés de son groupe.',
                img: [SHOTS.questions, 'Onglet Questions & batches : choisissez un groupe, ajoutez des plages de versets à un lot et suivez les lots utilisés ou disponibles.'],
                steps: [
                    '<strong>Choisissez le groupe</strong> en haut à droite de Questions & batches (par exemple JUZU 3).',
                    '<strong>Définissez le numéro de lot</strong>, la difficulté et la sourate, puis choisissez le verset de début et de fin.',
                    '<strong>Cliquez sur <span class="ui-label">Add to batch</span></strong> pour ajouter un autre passage au même lot, ou sur <span class="ui-label">Add &amp; next batch</span> pour enregistrer et passer au lot suivant.',
                    '<strong>Recherchez et filtrez</strong> la liste par sourate ou lot. Chaque carte montre les passages et si le lot est disponible, utilisé ou verrouillé.',
                    '<strong>Exportez</strong> la liste complète avec les boutons Excel ou PDF. Les PDF sont prêts à imprimer et incluent les en-têtes de lots.',
                    '<strong>À retenir :</strong> un lot utilisé ne peut plus être choisi pour un nouveau tour ; modifiez ou supprimez avec les icônes avant le début de l’événement.',
                ],
                callout: '<b>Préparez assez de lots :</b> créez au moins autant de lots que de participants par groupe, plus quelques lots de réserve, afin que chacun ait un choix neuf sur scène.',
            },
            participants: {
                n: '05', kicker: 'Inscription', title: 'Participants et inscription publique',
                lead: 'Les organisateurs peuvent ajouter des participants directement dans l’espace de travail ou partager le lien d’inscription publique. Chaque participant reçoit un code de référence ; photo et date de naissance restent attachées à sa fiche.',
                img: [SHOTS.register, 'Formulaire public : photo, identité, date de naissance, pays recherchable (Burundi par défaut), groupe et contact.'],
                img2: [SHOTS.participants, 'Onglet Participants admin : ajoutez ou approuvez les participants, téléversez les photos et exportez la liste.'],
                steps: [
                    '<strong>Partagez le lien d’inscription</strong> depuis Setup (<code>/register/&lt;slug&gt;</code>). Il n’accepte des inscriptions que si l’inscription publique et « Registration currently open » sont activés.',
                    '<strong>Le participant remplit le formulaire :</strong> nom complet, photo d’identité facultative (compressée automatiquement), date de naissance au format <code>DD/MM/YYYY</code> (les barres obliques s’ajoutent à la saisie), pays recherchable par défaut Burundi, ville (Bujumbura), téléphone (exemple +257 69 123 456) et groupe souhaité.',
                    '<strong>Ajout par l’organisateur :</strong> dans Participants, renseignez les mêmes champs et choisissez le statut Approved pour rendre le participant disponible immédiatement sur scène.',
                    '<strong>Gérez les photos :</strong> téléversez ou remplacez une photo avec l’action crayon ; téléchargez-la depuis la ligne pour les certificats ; la corbeille supprime la fiche.',
                    '<strong>Filtrez et exportez :</strong> recherchez par nom ou identifiant, filtrez par groupe, statut ou état de notation, puis exportez en Excel ou PDF avec des polices lisibles.',
                ],
                callout: '<b>Le stockage photo est optionnel :</b> si le stockage n’est pas configuré, les inscriptions aboutissent quand même sans photo. Les participants sans photo affichent partout un avatar avec leurs initiales.',
            },
            liveControl: {
                n: '06', kicker: 'Jour du concours', title: 'Piloter la scène en direct',
                lead: 'L’onglet Live stage est la salle de contrôle de l’organisateur. Vous placez un participant sur scène, suivez la progression des juges, puis clôturez ou réinitialisez le tour.',
                img: [SHOTS.adminLive, 'Onglet Live stage avec un participant actif et la progression des juges.'],
                img2: [SHOTS.liveGate, 'Le public saisit le code de scène à 6 caractères avant de regarder en lecture seule.'],
                steps: [
                    '<strong>Ouvrez Live stage</strong> dans le tableau de bord admin. Le panneau affiche le statut, le participant actif, les juges ayant validé et les lots disponibles.',
                    '<strong>Choisissez un participant approuvé et non noté</strong>, puis cliquez sur <span class="ui-label">Set active</span>. L’écran de scène affiche maintenant les numéros de lots non utilisés du groupe.',
                    '<strong>Forçage facultatif :</strong> si l’hôte de scène a besoin d’aide, choisissez un lot dans « Assign a batch » et cliquez sur <span class="ui-label">Assign</span> pour lancer la notation immédiatement.',
                    '<strong>Partagez le code public</strong> affiché dans Public stage access. Cliquez sur <span class="ui-label">Regenerate</span> pour remplacer un code divulgué ; les anciens spectateurs devront saisir le nouveau.',
                    '<strong>Close stage &amp; mark judged</strong> termine un tour plus tôt ; les juges n’ayant pas validé sont ignorés. <span class="ui-label">Reset stage</span> efface le participant actif et le lot sans clôturer.',
                ],
                callout: '<b>Après la fin :</b> la console de notation affiche « Session inactive » tandis que le Mushaf reste ouvert, et la scène affiche « Waiting for Questions » jusqu’à l’activation du participant suivant.',
            },
            liveFlow: {
                n: '07', kicker: 'Écran de salle', title: 'Dérouler un tour sur scène',
                lead: 'L’écran de scène est conçu pour la projection : grandes tuiles de lots, grand numéro choisi et progression sereine des juges. Le staff garde sa vue de contrôle connectée ; le public utilise la vue en lecture seule avec code.',
                img: [SHOTS.stageBatches, 'Scène en attente du choix du lot : seuls les lots non utilisés du groupe du participant s’affichent.'],
                img2: [SHOTS.stageJudging, 'Scène pendant la notation : numéro de lot choisi et nombre de juges devant encore valider.'],
                steps: [
                    '<strong>Activez le participant</strong> dans l’onglet Live stage admin. La scène affiche son groupe et les numéros de lots disponibles.',
                    '<strong>Le participant choisit un numéro</strong> sur scène ; l’hôte touche ce numéro dans la vue staff. Le tour passe à <span class="ui-label">Judging in progress</span>.',
                    '<strong>Les juges reçoivent le passage</strong> dans leur console pour le lot choisi. L’écran de scène montre le numéro du lot et attend les validations.',
                    '<strong>Fin automatique :</strong> quand tous les juges actifs valident, le tour se termine, le lot devient utilisé, le participant est marqué noté et la scène revient en attente.',
                    '<strong>Participant suivant :</strong> l’admin active le participant approuvé suivant. Le classement se met à jour automatiquement avec les notes validées.',
                ],
                callout: '<b>Accès public en lecture seule :</b> le public ouvre <code>/live/&lt;slug&gt;</code>, saisit une fois le code de scène et voit le même écran sans les contrôles de notation ni les noms des juges.',
            },
            judgeScoring: {
                n: '08', kicker: 'Notation', title: 'Console juge et notation',
                lead: 'La console juge réunit le passage en cours, le Mushaf et le tableau de notes. Les notes partent du maximum ; chaque juge travaille indépendamment et peut modifier sa propre note tant que le tour n’est pas clôturé.',
                img: [SHOTS.judge, 'Console de notation : contrôle du tour, récitation en cours, lots et panneau compact Score Control.'],
                steps: [
                    '<strong>Connectez-vous</strong> avec les identifiants juges créés par l’administrateur (<code>/judge</code>). Utilisez les sélecteurs COMPETITION et GROUP en haut pour filtrer.',
                    '<strong>Lisez la récitation :</strong> l’en-tête de référence reste fixe pendant le défilement des versets ; utilisez Previous/Next surah pour changer de passage dans le lot.',
                    '<strong>Ouvrez le Mushaf</strong> avec le bouton de l’en-tête ou du bloc de référence pour lire le passage dans le Mushaf de Médine, zoomer et changer de page.',
                    '<strong>Saisissez la note :</strong> les boutons rouges déduisent −0,5 ou −1 d’un critère ; les verts restaurent +0,5. Le total calculé se met à jour instantanément ; <span class="ui-label">Reset to full</span> remet au maximum.',
                    '<strong>Ajoutez des observations</strong> puis cliquez sur <span class="ui-label">Submit score</span>. Une nouvelle validation remplace votre note précédente pour ce critère, jamais celle d’un autre juge.',
                    '<strong>Turn Control :</strong> les juges peuvent aussi activer un participant, toucher une tuile de lot pour afficher son passage, ou ajouter/modifier des participants via Add participant.',
                ],
                callout: '<b>Visibilité :</b> chaque juge ne voit que sa propre saisie et des informations agrégées ; tous les juges actifs doivent valider pour clôturer automatiquement. L’administrateur peut clôturer manuellement si nécessaire.',
            },
            judgeContent: {
                n: '09', kicker: 'Outils de contenu partagés', title: 'Gestion de contenu par le juge',
                lead: 'Quand l’administrateur accorde l’accès au contenu à un juge, l’onglet Content apparaît à côté de Scoring. Il offre les mêmes outils groupes et questions que le tableau de bord organisateur.',
                img: [SHOTS.judgeGroups, 'Content → Groups : créez ou modifiez les catégories de participants de l’événement.'],
                img2: [SHOTS.judgeQuestions, 'Content → Questions : ajoutez des lots, recherchez des passages et exportez les listes.'],
                steps: [
                    '<strong>Demandez à l’organisateur</strong> de cliquer sur <span class="ui-label">Grant content</span> dans l’onglet Judges si vous devez préparer groupes ou questions.',
                    '<strong>Ouvrez l’onglet Content</strong> en haut de la console juge, puis passez de <b>Groups</b> à <b>Questions</b>.',
                    '<strong>Créez les groupes</strong> avec un nom clair et une description facultative ; les compteurs se mettent à jour après enregistrement.',
                    '<strong>Créez les lots</strong> en choisissant groupe, numéro de lot, sourate et plage de versets, puis Add to batch ou Add &amp; next batch.',
                    '<strong>Préparez des lots neufs</strong> avant le jour J : les lots disponibles sont sélectionnables sur scène, les lots utilisés sont verrouillés.',
                ],
                callout: '<b>L’accès est contrôlé par l’organisateur :</b> sans autorisation de contenu, l’onglet Content reste caché. La validation des notes reste personnelle et indépendante dans tous les cas.',
            },
            mushaf: {
                n: '10', kicker: 'Lecture du passage', title: 'Le lecteur Mushaf',
                lead: 'Le lecteur Mushaf intégré ouvre le passage exact du lot actif dans le Mushaf de Médine (604 pages). Seuls les utilisateurs connectés peuvent charger les pages, et chaque page est vérifiée avant affichage.',
                img: [SHOTS.mushaf, 'Lecteur Mushaf avec le passage en cours, la barre de zoom, la navigation et le panneau de notes docké.'],
                steps: [
                    '<strong>Ouvrez le Mushaf</strong> depuis la console juge. Le lecteur saute à la première page du passage en cours et met la référence en évidence.',
                    '<strong>Naviguez</strong> avec les flèches flottantes précédent/suivant, le balayage tactile ou les flèches du clavier ; utilisez l’indicateur de page (ex. 568 / 604) pour aller à une page, sourate, juz ou hizb.',
                    '<strong>Zoomez</strong> de 75 % à 300 % avec la barre d’outils. Utilisez ajuster/réinitialiser pour revenir à la page entière.',
                    '<strong>Notez en lisant :</strong> le panneau Score docké garde les boutons rouge/vert et Submit score à côté de la page ; <span class="ui-label">Back to question</span> ramène à la question.',
                    '<strong>Lecture hors ligne :</strong> les pages ouvertes sont mises en cache dans le navigateur (Saved for offline). Le badge indique Online ou Offline ; téléchargez les pages avant de compter sur le mode hors ligne.',
                ],
                callout: '<b>Sécurité de session :</b> quand un tour se termine, le panneau de notes affiche « Session inactive » et le Mushaf ouvert reste disponible pour la lecture jusqu’à sa fermeture.',
            },
            leaderboard: {
                n: '11', kicker: 'Résultats', title: 'Classements et pages publiques',
                lead: 'Les résultats deviennent publics dès que les notes sont validées et que la visibilité est publique. Les participants apparaissent avec leur photo si disponible, ou un avatar propre avec initiales sinon.',
                img: [SHOTS.leaderboard, 'Classement public : groupes, rangs, photos ou initiales et notes.'],
                img2: [SHOTS.results, 'Page publique des résultats listant les concours publiés par les organisations vérifiées.'],
                steps: [
                    '<strong>Définissez la visibilité</strong> dans Setup : Public montre noms et points ; les autres options limitent ce que le public voit.',
                    '<strong>Gérez les photos</strong> avec « Show participant photos on leaderboards ». Désactivé, le classement n’affiche que les avatars à initiales.',
                    '<strong>Partagez le lien du classement</strong> depuis Setup (<code>/leaderboard/&lt;slug&gt;</code>). Les visiteurs changent de groupe et actualisent pour voir les notes à jour.',
                    '<strong>Page publique des résultats :</strong> le public découvre les concours publiés sur <code>/results</code> et via « Find a competition » sur l’accueil.',
                    '<strong>Le staff voit toujours plus :</strong> admins et juges peuvent voir les photos, les télécharger et exporter les listes même si les photos publiques sont masquées.',
                ],
                callout: '<b>Équitable par conception :</b> le classement est calculé à partir des validations des juges actifs ; les tours supprimés ou rouverts sont exclus, et l’ordre vient des horodatages enregistrés, pas de l’heure d’actualisation du navigateur.',
            },
            checklist: {
                n: '12', kicker: 'Prêt pour l’événement', title: 'Liste de contrôle du jour J',
                lead: 'Un événement serein se prépare à l’avance. Utilisez cette liste la veille et le matin du concours, puis gardez l’onglet Live stage ouvert pendant les tours.',
                columns: [
                    ['Avant l’événement', [
                        'Organisation vérifiée et administrateur connecté sans difficulté.',
                        'Setup enregistré : critères, visibilité, inscription et choix des photos.',
                        'Groupes créés avec des noms et niveaux clairs.',
                        'Juges créés, affectés et identifiants transmis en privé.',
                        'Questions organisées en assez de lots par groupe.',
                        'Participants inscrits avec bonnes dates de naissance et groupes ; photos téléversées pour les certificats.',
                        'Liens du classement et de l’inscription partagés avec participants et public.',
                    ]],
                    ['Le jour du concours', [
                        'Ouvrir Live stage en organisateur et l’écran de scène sur le projecteur.',
                        'Partager le code de scène à 6 caractères avec le public s’il doit suivre en direct.',
                        'Juges connectés, concours et groupe sélectionnés, pages Mushaf téléchargées pour le hors-ligne.',
                        'Activer un participant à la fois ; confirmer le lot choisi sur scène.',
                        'Suivre la progression des juges ; clôturer manuellement seulement si un juge est indisponible.',
                        'Vérifier que la scène revient à Waiting for Questions puis choisir le participant suivant.',
                        'Après le dernier tour, vérifier le classement et télécharger les photos utiles aux certificats.',
                    ]],
                ],
                quickTitle: 'Référence rapide des pages',
                quickRows: [
                    ['Inscription organisation', '/signup'], ['Connexion (tout le staff)', '/login'], ['Tableau de bord organisateur', '/admin'],
                    ['Console juge', '/judge'], ['Inscription publique', '/register/<concours>'], ['Scène publique', '/live/<concours>'],
                    ['Classement public', '/leaderboard/<concours>'], ['Annuaire des concours', '/results'],
                ],
                closingTitle: 'Si quelque chose semble bloqué',
                closing: [
                    'Demandez à chaque juge actif d’actualiser la console juge : l’espace recharge le passage en cours depuis le serveur.',
                    'Si un juge ne peut pas valider, l’organisateur peut utiliser Close stage & mark judged pour terminer le tour.',
                    'Si une photo n’apparaît pas, vérifiez l’option photo du classement dans Setup et confirmez qu’une photo a été téléversée.',
                    'Si une page n’est pas en cache dans le Mushaf, reconnectez-vous et rouvrez-la avant de passer hors ligne.',
                ],
            },
        },
    },

    SW: {
        code: 'SW', lang: 'sw', file: 'OpenMusabaqah-User-Guide-SW.pdf',
        docTitle: 'OpenMusabaqa — Mwongozo wa Mtumiaji (Kiswahili)',
        cover: {
            kicker: 'OpenMusabaqa · Mwongozo wa Mtumiaji',
            title: 'Endesha <span>Musabaqa</span> yako kwa utulivu',
            sub: 'Mwongozo wa hatua kwa hatua wenye picha kwa mashirika, waamuzi, washindani, wahudumu wa jukwaa na hadhira — umeandaliwa kutoka skrini halisi za programu.',
            pill: 'Kiswahili · Toleo la mtumiaji 2026',
            metaLeft: 'OpenMusabaqa', metaLeftSub: 'Jukwaa la mashindano ya Qur’ani',
            metaRight: 'Kwa mashirika, waamuzi na washindani', metaRightSub: 'Ina picha 19 halisi za programu',
        },
        strip: 'Mwongozo wa Mtumiaji OpenMusabaqa',
        footer: 'OpenMusabaqa · Mwongozo wa Mtumiaji',
        tocTitle: 'Anza hapa',
        tocHeading: 'Jukwaa moja, fursa nne tulivu',
        tocLead: 'OpenMusabaqa inawaunganisha waandaaji, waamuzi, wahudumu wa jukwaa, washindani na hadhira katika nafasi moja. Fuata mwongozo huu kwa mpangilio ili kuandaa shindano, kisha ubaki nao siku ya mashindano.',
        lifecycle: [
            ['Shirika', 'Unda nafasi yako'], ['Shindano', 'Kanuni, vikundi, vigezo'], ['Watu', 'Waamuzi na washindani'],
            ['Maswali', 'Makundi ya aya'], ['Zamu ya moja kwa moja', 'Chagua kundi, hukumu'], ['Matokeo', 'Ubao na picha'],
        ],
        rolesHeading: 'Nani anatumia skrini ipi',
        roles: [
            ['Mpangaji (Admin)', '/admin', 'Huunda shindano, vikundi, maswali, waamuzi na washindani; hudhibiti jukwaa la moja kwa moja na kufuatilia alama.'],
            ['Muumuzi (Jaji)', '/judge', 'Husoma kifungu, hufungua Mushaf, hurekebisha alama na kuwasilisha kwa kujitegemea. Anaweza pia kuongeza washindani na kusimamia maudhui akipewa ruhusa.'],
            ['Mhudumu wa jukwaa', '/live/…', 'Huonyesha namba za makundi zilizopo kwenye skrini kuu na kufichua kundi alilolichagua mshindani.'],
            ['Mshindani', '/register/…', 'Hujisajili kupitia fomu ya umma ikiwa na picha ya pasipoti ya hiari, tarehe ya kuzaliwa na nchi.'],
            ['Hadhira', '/results na /leaderboard/…', 'Hupata mashindano, hufuata ubao wa washindi na hutazama jukwaa la moja kwa moja kwa msimbo wa herufi 6.'],
        ],
        tocLabel: 'Yaliyomo',
        toc: [
            ['01', 'Unda shirika lako', 'uk. 3'], ['02', 'Ingia na ufahamu nafasi yako', 'uk. 4'],
            ['03', 'Vikundi na akaunti za waamuzi', 'uk. 5'], ['04', 'Maswali na makundi', 'uk. 6'],
            ['05', 'Washindani na usajili', 'uk. 7'], ['06', 'Dhibiti jukwaa la moja kwa moja', 'uk. 8'],
            ['07', 'Endesha zamu jukwaani', 'uk. 9'], ['08', 'Konsoli ya muumuzi na alama', 'uk. 10'],
            ['09', 'Usimamizi wa maudhui na muumuzi', 'uk. 11'], ['10', 'Msomaji wa Mushaf', 'uk. 12'],
            ['11', 'Ubao wa washindi na kurasa za umma', 'uk. 13'], ['12', 'Orodha ya ukaguzi ya siku ya mashindano', 'uk. 14'],
        ],
        p2NoteTitle: 'Hujui pa kuanzia?',
        p2Note: 'Soma sura 1–6 kabla ya tukio ili kuandaa nafasi yako. Weka sura 7–12 wazi siku ya mashindano kwa jukwaa la moja kwa moja, uamuzi, Mushaf na matokeo.',
        pages: {
            signup: {
                n: '01', kicker: 'Kuanza', title: 'Unda shirika lako',
                lead: 'Kila shirika hupata nafasi yake tulivu. Akaunti unayounda hapa inakuwa msimamizi wa shirika anayesimamia mashindano, waamuzi na kurasa za umma.',
                img: [SHOTS.signup, 'Ukurasa wa usajili wa shirika: taarifa za shirika na akaunti ya msimamizi.'],
                steps: [
                    '<strong>Fungua ukurasa wa kwanza</strong> na uchague <span class="ui-label">Start Musabaqa</span>, au nenda moja kwa moja kwenye <code>/signup</code>.',
                    '<strong>Jaza taarifa za shirika</strong>: jina, barua pepe, simu, anwani, nchi na mji. Nchi inatafutwa na huanza na Burundi; mji unaonyesha Bujumbura na simu mfano +257 69 123 456.',
                    '<strong>Unda akaunti ya msimamizi</strong>: jina la kuonyesha, jina la mtumiaji la hiari (hutengenezwa kiotomatiki likiwa tupu), nenosiri na uthibitisho.',
                    '<strong>Wasilisha fomu.</strong> OpenMusabaqa huunda shirika na kutuma barua pepe ya uthibitisho ikiwa utumaji wa barua pepe umewekwa.',
                    '<strong>Thibitisha barua pepe yako</strong> kwa kiungo kilichomo, kisha uingie. Barua pepe ikikosekana, tumia “Resend verification email” kwenye ukurasa wa kuingia.',
                ],
                callout: '<b>Kumbuka:</b> tumia barua pepe ya kudumu ya shirika na nenosiri imara. Akaunti ya msimamizi pia ni akaunti ya wafanyakazi: inaweza kufungua konsoli ya muumuzi kutoka dashibodi.',
            },
            workspace: {
                n: '02', kicker: 'Mwelekeo', title: 'Ingia na ufahamu nafasi yako',
                lead: 'Wasimamizi na waamuzi hutumia ukurasa mmoja wa kuingia. Baada ya kuingia, msimamizi hufika kwenye dashibodi ya shirika ambapo kila sehemu ya shindano iko mbofyo mmoja.',
                img: [SHOTS.login, 'Ukurasa wa kuingia kwa pamoja kwa wasimamizi na waamuzi.'],
                img2: [SHOTS.setup, 'Mipangilio ya shindano: utambulisho, mwonekano, vigezo vya alama na viungo vya umma.'],
                steps: [
                    '<strong>Ingia</strong> kwa jina la mtumiaji na nenosiri. Umesahau nenosiri? Tumia “Forgot password?” kupokea kiungo cha kubadilisha.',
                    '<strong>Chagua shindano</strong> kwenye kichaguzi cha juu. Bofya <span class="ui-label">New competition</span> kuunda lingine.',
                    '<strong>Tumia vichupo</strong>: <b>Setup</b>, <b>Groups</b>, <b>Questions</b>, <b>Participants</b>, <b>Judges</b> na <b>Live stage</b>.',
                    '<strong>Fungua Setup</strong> kuweka jina, slug ya umma, hali, maelezo, mwonekano wa ubao, alama za kudumu au asilimia, rangi ya mada na chaguo za usajili wa umma.',
                    '<strong>Ongeza vigezo vya alama</strong> kama Tajweed na Kukariri. Waamuzi huanza na alama kamili; vitufe vyekundu hupunguza na vya kijani hurejesha.',
                    '<strong>Shiriki viungo</strong> vya chini: fomu ya usajili wa umma, ubao wa washindi na jukwaa la wafanyakazi.',
                ],
                callout: '<b>Mwonekano wa picha:</b> Setup ina “Show participant photos on leaderboards”. Iondoe alama kama shirika lako linapendelea herufi za kwanza tu kwenye ubao wa umma. Picha zilizowekwa zinabaki kwa wafanyakazi.',
            },
            groupsJudges: {
                n: '03', kicker: 'Watu na ngazi', title: 'Vikundi na akaunti za waamuzi',
                lead: 'Vikundi hugawanya washindani kwa Juzu, umri au ngazi; waamuzi ni wafanyakazi wanaotoa alama kwa kujitegemea. Vyote vinasimamiwa kutoka dashibodi moja.',
                img: [SHOTS.groups, 'Kichupo cha Groups: unda makundi na uone washindani na maswali kwa kila kundi.'],
                img2: [SHOTS.judges, 'Kichupo cha Judges: unda taarifa za kuingia za waamuzi, waweke kwenye shindano na udhibiti ruhusa ya maudhui.'],
                steps: [
                    '<strong>Vikundi:</strong> weka jina (kwa mfano <code>JUZU 30</code> au <code>LEVEL 2</code>), maelezo ya hiari, kisha <span class="ui-label">Add group</span>. Hariri au futa kwa alama za kalamu na pipa.',
                    '<strong>Waamuzi:</strong> fungua Judges, weka jina la kuonyesha na kwa hiari jina la mtumiaji, nenosiri, barua pepe na simu. Acha jina la mtumiaji/nenosiri tupu ili vitengenezwe kiotomatiki.',
                    '<strong>Mpe muumuzi shindano</strong> (weka “Assign to this competition” imetikiwa) kisha bofya <span class="ui-label">Create judge</span>. Mpe taarifa za kuingia kwa faragha.',
                    '<strong>Ruhusa ya ziada:</strong> bofya <span class="ui-label">Grant content</span> ili muumuzi pia asimamie vikundi na maswali, au <span class="ui-label">Unassign</span> kumtoa kwenye shindano.',
                    '<strong>Zima au badilisha</strong> muumuzi kwa vitendo vya mstari wake pale ruhusa inapaswa kusimama au taarifa kubadilika.',
                ],
                callout: '<b>Uhuru ni muhimu:</b> kila muumuzi hai aliyewekwa ana alama moja kwa kila mshindani na huwasilisha peke yake. Zamu hufungwa waamuzi wote hai wanapowasilisha, au msimamizi anapofunga kwa mkono.',
            },
            questions: {
                n: '04', kicker: 'Maudhui', title: 'Maswali na makundi',
                lead: 'Kundi ni seti ndogo ya maswali yanayoonyeshwa pamoja kwa waamuzi katika zamu moja. Jukwaani, mshindani huchagua namba ya kundi kutoka makundi yasiyotumika ya kikundi chake.',
                img: [SHOTS.questions, 'Kichupo cha Questions & batches: chagua kikundi, ongeza aya kwenye kundi na fuata makundi yaliyotumika au yaliyopo.'],
                steps: [
                    '<strong>Chagua kikundi</strong> juu kulia kwenye Questions & batches (kwa mfano JUZU 3).',
                    '<strong>Weka namba ya kundi</strong>, ugumu na sura, kisha chagua aya ya kuanzia na ya kuishia.',
                    '<strong>Bofya <span class="ui-label">Add to batch</span></strong> kuongeza kifungu kingine kwenye kundi hilo, au <span class="ui-label">Add &amp; next batch</span> kuhifadhi na kwenda kundi linalofuata.',
                    '<strong>Tafuta na chuja</strong> orodha kwa jina la sura au kundi. Kila kadi inaonyesha vifungu na kama kundi liko tayari, limetumika au limefungwa.',
                    '<strong>Hamisha</strong> orodha kamili kwa vitufe vya Excel au PDF. PDF zimepangwa kuchapishwa na zina vichwa vya makundi.',
                    '<strong>Muhimu:</strong> kundi lililotumika haliwezi kuchaguliwa tena kwa zamu mpya; hariri au futa kwa alama kabla ya tukio kuanza.',
                ],
                callout: '<b>Andaa makundi ya kutosha:</b> tengeneza angalau makundi mengi kama washindani wa kila kikundi, pamoja na ya ziada, ili kila mshindani apate chaguo jipya jukwaani.',
            },
            participants: {
                n: '05', kicker: 'Usajili', title: 'Washindani na usajili wa umma',
                lead: 'Waandaaji wanaweza kuongeza washindani moja kwa moja kwenye nafasi ya kazi, au kushiriki kiungo cha usajili wa umma. Kila mshindani hupata msimbo wa kumbukumbu; picha ya pasipoti na tarehe ya kuzaliwa hubaki kwenye kumbukumbu yake.',
                img: [SHOTS.register, 'Fomu ya usajili wa umma: picha, utambulisho, tarehe ya kuzaliwa, nchi inayotafutwa (Burundi kwa kawaida), kikundi na mawasiliano.'],
                img2: [SHOTS.participants, 'Kichupo cha Participants cha msimamizi: ongeza au idhinisha washindani, weka picha na hamisha orodha.'],
                steps: [
                    '<strong>Shiriki kiungo cha usajili</strong> kutoka Setup (<code>/register/&lt;slug&gt;</code>). Kinakubali usajili tu wakati usajili wa umma na “Registration currently open” vimewashwa.',
                    '<strong>Mshindani hujaza fomu:</strong> jina kamili, picha ya pasipoti ya hiari (husinywa kiotomatiki), tarehe ya kuzaliwa <code>DD/MM/YYYY</code> (mikato huongezwa unapoandika), nchi inayotafutwa huanza Burundi, mji (Bujumbura), simu (mfano +257 69 123 456) na kikundi anachotaka.',
                    '<strong>Msimamizi huongeza moja kwa moja:</strong> kwenye Participants jaza taarifa zilezile na uchague hali Approved ili mshindani apatikane mara moja jukwaani.',
                    '<strong>Simamia picha:</strong> weka au badilisha picha kwa kalamu; pakua picha kutoka mstari kwa cheti; pipa hufuta kumbukumbu.',
                    '<strong>Chuja na hamisha:</strong> tafuta kwa jina au kitambulisho, chuja kwa kikundi, hali au uamuzi, kisha hamisha Excel au PDF kwa maandishi yanayosomeka.',
                ],
                callout: '<b>Hifadhi ya picha ni ya hiari:</b> hifadhi isipowekwa, usajili bado unafanikiwa bila picha. Washindani wasio na picha huonyeshwa kwa herufi za kwanza kila mahali.',
            },
            liveControl: {
                n: '06', kicker: 'Siku ya mashindano', title: 'Dhibiti jukwaa la moja kwa moja',
                lead: 'Kichupo cha Live stage ni chumba cha udhibiti cha mpangaji. Unamweka mshindani mmoja jukwaani, unafuata maendeleo ya waamuzi, kisha unafunga au kurekebisha zamu.',
                img: [SHOTS.adminLive, 'Kichupo cha Live stage cha msimamizi kikiwa na mshindani hai na maendeleo ya waamuzi.'],
                img2: [SHOTS.liveGate, 'Hadhira huingiza msimbo wa jukwaa wa herufi 6 kabla ya kutazama bila kuhariri.'],
                steps: [
                    '<strong>Fungua Live stage</strong> kwenye dashibodi ya msimamizi. Paneli inaonyesha hali, mshindani hai, waamuzi waliowasilisha na makundi yaliyopo.',
                    '<strong>Chagua mshindani aliyedhinishwa ambaye hajahukumiwa</strong> kisha bofya <span class="ui-label">Set active</span>. Skrini ya jukwaa sasa inaonyesha namba za makundi yasiyotumika ya kikundi chake.',
                    '<strong>Ubadilishaji wa hiari:</strong> mhudumu wa jukwaa akihitaji msaada, chagua kundi kwenye “Assign a batch” na bofya <span class="ui-label">Assign</span> kuanza uamuzi mara moja.',
                    '<strong>Shiriki msimbo wa umma</strong> unaoonekana kwenye Public stage access. Bofya <span class="ui-label">Regenerate</span> kubadilisha msimbo uliovuja; watazamaji wa zamani wataingiza mpya.',
                    '<strong>Close stage &amp; mark judged</strong> humaliza zamu mapema; waamuzi wasiowasilisha huachwa. <span class="ui-label">Reset stage</span> huondoa mshindani hai na kundi bila kufunga.',
                ],
                callout: '<b>Baada ya kumaliza:</b> skrini ya alama ya muumuzi hurudi “Session inactive” wakati Mushaf hubaki wazi, na jukwaa huonyesha “Waiting for Questions” hadi mshindani mwingine awashwe.',
            },
            liveFlow: {
                n: '07', kicker: 'Skrini ya ukumbi', title: 'Endesha zamu jukwaani',
                lead: 'Skrini ya jukwaa imeundwa kwa kuonyeshwa kwenye kiwambaza: vipande vikubwa vya makundi, namba kubwa iliyochaguliwa na maendeleo tulivu ya waamuzi. Wafanyakazi hubaki na udhibiti; hadhira hutumia msimbo bila kuhariri.',
                img: [SHOTS.stageBatches, 'Jukwaa likisubiri kuchagua kundi: makundi yasiyotumika ya kikundi cha mshindani pekee yanaonekana.'],
                img2: [SHOTS.stageJudging, 'Jukwaa wakati wa uamuzi: namba ya kundi iliyochaguliwa na idadi ya waamuzi wanaosubiriwa.'],
                steps: [
                    '<strong>Mwashishe mshindani</strong> kwenye kichupo cha Live stage cha msimamizi. Jukwaa linaonyesha kikundi chake na namba za makundi yaliyopo.',
                    '<strong>Mshindani huchagua namba</strong> jukwaani; mhudumu hubonyeza namba hiyo kwenye skrini ya wafanyakazi. Zamu inaingia <span class="ui-label">Judging in progress</span>.',
                    '<strong>Waamuzi hupokea kifungu</strong> kwenye konsoli yao kwa kundi lililochaguliwa. Skrini ya jukwaa inaonyesha namba ya kundi na kusubiri waamuzi kuwasilisha.',
                    '<strong>Kumalizika kiotomatiki:</strong> waamuzi wote hai wanapowasilisha, zamu inakamilika, kundi linawekwa kama limetumika, mshindani anahukumiwa na jukwaa hurudi kusubiri.',
                    '<strong>Mshindani anayefuata:</strong> msimamizi humwasha aliyedhinishwa anayefuata. Ubao wa washindi hujiweka sawa kiotomatiki kutokana na alama zilizowasilishwa.',
                ],
                callout: '<b>Ufikiaji wa umma bila kuhariri:</b> hadhira hufungua <code>/live/&lt;slug&gt;</code>, huingiza msimbo wa jukwaa mara moja na kutazama skrini hiyo bila vidhibiti vya alama au majina ya waamuzi.',
            },
            judgeScoring: {
                n: '08', kicker: 'Uamuzi', title: 'Konsoli ya muumuzi na alama',
                lead: 'Konsoli ya muumuzi huweka kifungu cha sasa, Mushaf na jedwali la alama pamoja. Alama huanza na kiwango kamili; kila muumuzi hufanya kazi peke yake na anaweza kubadilisha alama zake hadi zamu ifungwe.',
                img: [SHOTS.judge, 'Konsoli ya alama: udhibiti wa zamu, kifungu cha sasa, makundi na paneli ndogo ya Score Control.'],
                steps: [
                    '<strong>Ingia</strong> kwa taarifa za muumuzi zilizoundwa na msimamizi (<code>/judge</code>). Tumia vichaguzi vya COMPETITION na GROUP juu kuchuja.',
                    '<strong>Soma kifungu:</strong> kichwa cha kumbukumbu hubaki mahali wakati aya zinapopita chini; tumia Previous/Next surah kubadilisha kifungu kwenye kundi.',
                    '<strong>Fungua Mushaf</strong> kwa kitufe cha kichwa au kifungu ili kusoma kwenye Mushaf wa Madina, kuvuta ukubwa na kugeuza kurasa.',
                    '<strong>Weka alama:</strong> vitufe vyekundu hupunguza −0.5 au −1 kwa kigezo; vya kijani hurejesha +0.5. Jumla husasishwa mara moja; <span class="ui-label">Reset to full</span> hurudia kiwango kamili.',
                    '<strong>Ongeza maelezo</strong> kisha bofya <span class="ui-label">Submit score</span>. Kuwasilisha tena hubadilisha alama yako ya awali kwa kigezo hicho, si ya muumuzi mwingine.',
                    '<strong>Turn Control:</strong> waamuzi wanaweza pia kumwasha mshindani, kubonyeza kipande cha kundi kuona kifungu, au kuongeza/kuhariri washindani kwa Add participant.',
                ],
                callout: '<b>Mwonekano:</b> kila muumuzi huona maandishi yake tu na taarifa za jumla; waamuzi wote hai wanapaswa kuwasilisha kabla ya zamu kufungwa kiotomatiki. Msimamizi anaweza kufunga zamu kwa mkono inapohitajika.',
            },
            judgeContent: {
                n: '09', kicker: 'Zana za maudhui za pamoja', title: 'Usimamizi wa maudhui na muumuzi',
                lead: 'Msimamizi anapompa muumuzi ruhusa ya maudhui, kichupo cha Content huonekana kando ya Scoring. Hutoa zana zilezile za vikundi na maswali kama dashibodi ya mpangaji.',
                img: [SHOTS.judgeGroups, 'Content → Groups: unda au hariri makundi ya washindani ya tukio.'],
                img2: [SHOTS.judgeQuestions, 'Content → Questions: ongeza makundi ya maswali, tafuta vifungu na hamisha orodha.'],
                steps: [
                    '<strong>Mwombe msimamizi</strong> abonyeze <span class="ui-label">Grant content</span> kwenye kichupo cha Judges ikiwa unahitaji kuandaa vikundi au maswali.',
                    '<strong>Fungua kichupo cha Content</strong> juu ya konsoli ya muumuzi, kisha badilisha kati ya <b>Groups</b> na <b>Questions</b>.',
                    '<strong>Unda vikundi</strong> kwa jina wazi na maelezo ya hiari; hesabu husasishwa baada ya kuhifadhi.',
                    '<strong>Unda makundi ya maswali</strong> kwa kuchagua kikundi, namba ya kundi, sura na aya, kisha Add to batch au Add &amp; next batch.',
                    '<strong>Andaa makundi mapya</strong> kabla ya siku ya mashindano: yaliyopo yanaweza kuchaguliwa jukwaani, yaliyotumika yamefungwa.',
                ],
                callout: '<b>Ufikiaji hudhibitiwa na msimamizi:</b> bila ruhusa ya maudhui, kichupo cha Content hakionekani. Uwasilishaji wa alama unabaki wa kibinafsi na huru kila wakati.',
            },
            mushaf: {
                n: '10', kicker: 'Kusoma kifungu', title: 'Msomaji wa Mushaf',
                lead: 'Msomaji wa Mushaf uliojengwa hufungua kifungu halisi cha kundi hai kwenye Mushaf wa Madina wa kurasa 604. Watumiaji walioingia pekee wanaweza kupakia kurasa, na kila ukurasa huthibitishwa kabla ya kuonyeshwa.',
                img: [SHOTS.mushaf, 'Msomaji wa Mushaf wenye kifungu cha sasa, zana ya kuvuta ukubwa, urambazaji na paneli ya alama.'],
                steps: [
                    '<strong>Fungua Mushaf</strong> kutoka konsoli ya muumuzi. Msomaji huruka hadi ukurasa wa kwanza wa kifungu cha sasa na kuonyesha kumbukumbu.',
                    '<strong>Pitia kurasa</strong> kwa mishale inayoelea ya nyuma/mbele, kutelezesha kwa kugusa au mishale ya kibodi; tumia kiashiria cha ukurasa (mfano 568 / 604) kwenda kwa ukurasa, sura, juz au hizb.',
                    '<strong>Vuta ukubwa</strong> kutoka 75% hadi 300% kwa zana. Tumia kurekebisha/kurudisha kuona ukurasa mzima.',
                    '<strong>Toa alama ukisoma:</strong> paneli ya Score iliyowekwa pembeni huweka vitufe vyekundu/kijani na Submit score karibu na ukurasa; <span class="ui-label">Back to question</span> hurudisha kwenye swali.',
                    '<strong>Kusoma nje ya mtandao:</strong> kurasa unazofungua huhifadhiwa kwenye kivinjari (Saved for offline). Alama inaonyesha Online au Offline; pakua kurasa ukiwa mtandaoni kabla ya kutumia nje ya mtandao.',
                ],
                callout: '<b>Usalama wa kipindi:</b> zamu inapokamilika, paneli ya alama inaonyesha “Session inactive” na Mushaf wazi hubaki kusomwa hadi uifunge.',
            },
            leaderboard: {
                n: '11', kicker: 'Matokeo', title: 'Ubao wa washindi na kurasa za umma',
                lead: 'Matokeo huonekana kwa umma mara alama zinapowasilishwa na mwonekano ukiwa wa umma. Washindani huonekana na picha zao ikiwa zipo, au herufi za kwanza ikiwa hakuna picha.',
                img: [SHOTS.leaderboard, 'Ubao wa umma: vikundi, vyeo, picha au herufi za kwanza na alama.'],
                img2: [SHOTS.results, 'Ukurasa wa umma wa matokeo ukiorodhesha mashindano yaliyochapishwa na mashirika yaliyothibitishwa.'],
                steps: [
                    '<strong>Weka mwonekano wa ubao</strong> kwenye Setup: Public huonyesha majina na alama; chaguo mengine hupunguza mwonekano wa umma.',
                    '<strong>Dhibiti picha</strong> kwa “Show participant photos on leaderboards”. Ikizimwa, ubao huonyesha herufi za kwanza tu.',
                    '<strong>Shiriki kiungo cha ubao</strong> kutoka Setup (<code>/leaderboard/&lt;slug&gt;</code>). Wageni hubadilisha vikundi na kusasisha kuona alama mpya.',
                    '<strong>Ukurasa wa matokeo ya umma:</strong> wageni hugundua mashindano kwenye <code>/results</code> na “Find a competition” kwenye ukurasa wa kwanza.',
                    '<strong>Wafanyakazi huona zaidi:</strong> wasimamizi na waamuzi wanaweza kuona picha, kuzipakua na kuhamisha orodha hata picha za umma zimefichwa.',
                ],
                callout: '<b>Haki kwa muundo:</b> ubao hukokotolewa kutoka uwasilishaji wa waamuzi hai; zamu zilizoondolewa au kufunguliwa tena hazijumuishwi, na mpangilio hutokana na muda wa alama zilizohifadhiwa, si muda wa kusasisha kivinjari.',
            },
            checklist: {
                n: '12', kicker: 'Tayari kwa tukio', title: 'Orodha ya ukaguzi ya siku ya mashindano',
                lead: 'Tukio tulivu huandaliwa mapema. Tumia orodha hii siku moja kabla na asubuhi ya mashindano, kisha weka kichupo cha Live stage wazi wakati wa zamu.',
                columns: [
                    ['Kabla ya tukio', [
                        'Shirika limethibitishwa na msimamizi anaweza kuingia.',
                        'Setup imehifadhiwa: vigezo vya alama, mwonekano, usajili na chaguo la picha.',
                        'Vikundi vimeundwa kwa majina na ngazi wazi.',
                        'Waamuzi wameundwa, kuwekwa kwenye shindano na taarifa za kuingia kushirikiwa faragha.',
                        'Maswali yamepangwa katika makundi ya kutosha kwa kila kikundi.',
                        'Washindani wamesajiliwa na tarehe sahihi za kuzaliwa na vikundi; picha zimewekwa kwa vyeti.',
                        'Viungo vya ubao na usajili vimeshirikiwa na washindani na hadhira.',
                    ]],
                    ['Siku ya mashindano', [
                        'Fungua Live stage kama mpangaji na fungua skrini ya jukwaa kwenye kiwambaza.',
                        'Shiriki msimbo wa jukwaa wa herufi 6 na hadhira ikiwa watafuata moja kwa moja.',
                        'Waamuzi wameingia, shindano na kikundi vimechaguliwa, kurasa za Mushaf zimepakuliwa kwa nje ya mtandao.',
                        'Mwashishe mshindani mmoja kwa wakati; thibitisha kundi alilochagua jukwaani.',
                        'Fuata maendeleo ya waamuzi; funga kwa mkono tu muumuzi asipopatikana.',
                        'Thibitisha jukwaa limerudi Waiting for Questions kisha chagua mshindani anayefuata.',
                        'Baada ya zamu ya mwisho, hakikisha ubao wa washindi na upakue picha zinazohitajika kwa vyeti.',
                    ]],
                ],
                quickTitle: 'Marejeo ya haraka ya kurasa',
                quickRows: [
                    ['Usajili wa shirika', '/signup'], ['Kuingia (wafanyakazi wote)', '/login'], ['Dashibodi ya mpangaji', '/admin'],
                    ['Konsoli ya muumuzi', '/judge'], ['Usajili wa umma', '/register/<shindano>'], ['Jukwaa la umma', '/live/<shindano>'],
                    ['Ubao wa umma', '/leaderboard/<shindano>'], ['Orodha ya mashindano', '/results'],
                ],
                closingTitle: 'Kitu kikionekana kimekwama',
                closing: [
                    'Mwombe kila muumuzi hai asasishe konsoli ya muumuzi; nafasi ya kazi hupakia kifungu cha sasa kutoka seva.',
                    'Muumuzi asipoweza kuwasilisha, msimamizi anaweza kubofya Close stage & mark judged kumaliza zamu.',
                    'Picha isipoonekana, angalia chaguo la picha la ubao kwenye Setup na hakikisha mshindani ameweka picha.',
                    'Ukurasa usipohifadhiwa kwenye Mushaf, unganisha tena na uufungue kabla ya kutumia nje ya mtandao.',
                ],
            },
        },
    },
};

function pageShell(t, pageNo, stripLabel, inner) {
    return `<section class="page"><div class="page-inner">
    <div class="top-strip"><span class="brand"><span class="mark"></span> ${esc(t.strip)}</span><span>${esc(stripLabel)}</span></div>
    ${inner}
    <div class="footer"><span>${esc(t.footer)}</span><span>${String(pageNo).padStart(2, '0')}</span></div>
  </div></section>`;
}

function renderCover(t) {
    return `<section class="page dark">
  <img class="img-cover" src="../images/cover-hero.jpg" alt="" />
  <div class="cover-overlay"></div>
  <div class="lang-badge">${esc(t.code)}</div>
  <div class="cover-content">
    <div class="cover-kicker">${esc(t.cover.kicker)}</div>
    <h1 class="cover-title">${t.cover.title}</h1>
    <p class="cover-sub">${esc(t.cover.sub)}</p>
    <div class="cover-pill">${esc(t.cover.pill)}</div>
    <div class="cover-meta">
      <div><div style="font-weight:800;color:#fff;font-size:9.5pt;letter-spacing:.04em;">${esc(t.cover.metaLeft)}</div><div>${esc(t.cover.metaLeftSub)}</div></div>
      <div style="text-align:right;"><div>${esc(t.cover.metaRight)}</div><div>${esc(t.cover.metaRightSub)}</div></div>
    </div>
  </div>
</section>`;
}

function renderContents(t) {
    const flow = t.lifecycle.map(([b, d], i) => `${i ? '<span class="arrow">→</span>' : ''}<div class="node"><b>${esc(b)}</b>${esc(d)}</div>`).join('');
    const roles = t.roles.map(([role, where, ability]) => `<tr><td><b>${esc(role)}</b></td><td><code>${esc(where)}</code></td><td>${esc(ability)}</td></tr>`).join('');
    const toc = t.toc.map(([n, title, pg]) => `<div class="item"><span class="num">${esc(n)}</span><span class="title">${esc(title)}</span><span class="pg">${esc(pg)}</span></div>`).join('');
    const inner = `
    <div class="eyebrow">${esc(t.tocTitle)}</div>
    <h2 class="chapter">${esc(t.tocHeading)}</h2>
    <p class="lead">${esc(t.tocLead)}</p>
    <div class="flow">${flow}</div>
    <div class="side wide-left">
      <div>
        <h3>${esc(t.rolesHeading)}</h3>
        <table>
          <tr><th>${t.code === 'FR' ? 'Rôle' : t.code === 'SW' ? 'Wajibu' : 'Role'}</th><th>${t.code === 'FR' ? 'Écran' : t.code === 'SW' ? 'Skrini' : 'Screen'}</th><th>${t.code === 'FR' ? 'Actions clés' : t.code === 'SW' ? 'Kazi kuu' : 'Key abilities'}</th></tr>
          ${roles}
        </table>
      </div>
      <div>
        <h3>${esc(t.tocLabel)}</h3>
        <div class="toc" style="grid-template-columns:1fr;">${toc}</div>
      </div>
    </div>
    <div class="note-box" style="margin-top:auto;"><h4>${esc(t.p2NoteTitle)}</h4><p>${esc(t.p2Note)}</p></div>`;
    return pageShell(t, 2, t.tocTitle, inner);
}

function renderSection(t, key, pageNo) {
    const p = t.pages[key];
    const steps = p.steps ? `<ol class="steps">${p.steps.map((s) => `<li>${s}</li>`).join('')}</ol>` : '';
    const callout = p.callout ? `<div class="callout gold">${p.callout}</div>` : '';
    const imgs = (p.img ? [p.img] : []).concat(p.img2 ? [p.img2] : []);
    const figure = (entry, cropClass = '') => entry
        ? `<figure class="figure"><img class="${cropClass}" src="${entry[0]}" alt="" /><figcaption>${esc(entry[1])}</figcaption></figure>`
        : '';
    let body = '';
    if (key === 'workspace') {
        body = `<div class="side wide-left">
          <div class="stack">${figure(p.img, 'crop-md')}${callout}</div>
          <div class="stack">${steps}</div>
        </div>
        <div class="figs-2" style="margin-top:2.4mm;">${figure(p.img2, 'crop-sm')}</div>`;
    } else if (key === 'groupsJudges' || key === 'participants' || key === 'judgeContent' || key === 'leaderboard') {
        body = `${steps}${callout}<div class="figs-2">${figure(p.img, 'crop')}${figure(p.img2, 'crop')}</div>`;
    } else if (key === 'liveFlow') {
        body = `${steps}${callout}<div class="figs-2">${figure(p.img, 'crop')}${figure(p.img2, 'crop')}</div>`;
    } else if (key === 'mushaf') {
        body = `${steps}${callout}<div style="margin-top:1.8mm;">${figure(p.img)}</div>`;
    } else if (key === 'questions' || key === 'judgeScoring' || key === 'signup') {
        body = `${steps}${callout}${figure(p.img, key === 'questions' ? 'crop-lg' : 'crop-lg')}`;
    } else if (key === 'liveControl') {
        body = `${steps}${callout}<div class="figs-2">${figure(p.img, 'crop')}${figure(p.img2, 'crop')}</div>`;
    } else if (key === 'checklist') {
        const tagline = t.code === 'FR' ? 'Une scène sereine. Des juges équitables. Un chemin clair vers le classement.' : t.code === 'SW' ? 'Jukwaa tulivu. Waamuzi wa haki. Njia wazi kuelekea ubao wa washindi.' : 'Calm stage. Fair judges. Clear path to the leaderboard.';
        const cols = p.columns.map(([title, items]) => `<div class="card tint"><h4>${esc(title)}</h4><ul class="checklist">${items.map((item) => `<li>${esc(item)}</li>`).join('')}</ul></div>`).join('');
        const rows = p.quickRows.map(([label, url]) => `<tr><td><b>${esc(label)}</b></td><td><code>${esc(url)}</code></td></tr>`).join('');
        body = `<div class="cols-2">${cols}</div>
        <div class="side" style="margin-top:2.8mm;">
          <div><h3 style="margin-top:0;">${esc(p.quickTitle)}</h3><table>${rows}</table></div>
          <div><h3 style="margin-top:0;">${esc(p.closingTitle)}</h3><ul class="checklist">${p.closing.map((item) => `<li>${esc(item)}</li>`).join('')}</ul></div>
        </div>
        <div class="note-box" style="margin-top:3mm;"><p><b style="color:#f6dc95;">OpenMusabaqa</b> — ${esc(tagline)}</p></div>`;
    } else {
        body = `${steps}${callout}<div class="figs-2">${imgs.map((entry) => figure(entry, 'crop')).join('')}</div>`;
    }
    const inner = `
    <div class="chapter-head">
      <div class="chapter-num">${esc(p.n)}</div>
      <div class="ch-text"><div class="kicker">${esc(p.kicker)}</div><h2 class="chapter">${esc(p.title)}</h2></div>
    </div>
    <p class="lead">${esc(p.lead)}</p>
    ${body}`;
    return pageShell(t, pageNo, p.kicker, inner);
}

function buildHtml(t) {
    const pages = [renderCover(t), renderContents(t)];
    const order = ['signup', 'workspace', 'groupsJudges', 'questions', 'participants', 'liveControl', 'liveFlow', 'judgeScoring', 'judgeContent', 'mushaf', 'leaderboard', 'checklist'];
    order.forEach((key, index) => pages.push(renderSection(t, key, index + 3)));
    return `<!doctype html>
<html lang="${t.lang}">
<head>
<meta charset="utf-8" />
<title>${esc(t.docTitle)}</title>
<style>${CSS}</style>
</head>
<body>
${pages.join('\n')}
</body>
</html>`;
}

const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);
const browser = candidates.find((candidate) => existsSync(candidate));
if (!browser) {
    console.error('No Chromium-based browser found. Set CHROME_PATH and retry.');
    process.exit(1);
}

for (const missing of Object.values(SHOTS)) {
    const full = resolve(here, missing);
    if (!existsSync(full)) console.warn(`Warning: screenshot missing ${missing}`);
}

mkdirSync(profileDir, { recursive: true });
mkdirSync(outDir, { recursive: true });

for (const t of Object.values(T)) {
    const html = buildHtml(t);
    const htmlPath = resolve(here, `user-guide-${t.code.toLowerCase()}.html`);
    const outPath = resolve(outDir, t.file);
    writeFileSync(htmlPath, html, 'utf8');
    execFileSync(browser, [
        '--headless=new',
        '--disable-gpu',
        '--no-sandbox',
        '--allow-file-access-from-files',
        '--no-pdf-header-footer',
        '--print-to-pdf-no-header',
        `--user-data-dir=${profileDir}`,
        `--print-to-pdf=${outPath}`,
        pathToFileURL(htmlPath).href,
    ], { stdio: 'ignore', timeout: 180_000 });
    if (!existsSync(outPath)) throw new Error(`PDF not created for ${t.code}`);
    const buffer = readFileSync(outPath);
    const pages = (buffer.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
    console.log(`${t.code}: ${t.file} (${(statSync(outPath).size / 1024).toFixed(0)} KB, ~${pages} pages)`);
}

rmSync(profileDir, { recursive: true, force: true });
console.log('User guides built.');
