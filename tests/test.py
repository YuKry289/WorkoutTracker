import json, subprocess, sys, time, os
from playwright.sync_api import sync_playwright
ROOT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')
srv=subprocess.Popen([sys.executable,'-m','http.server','8765','-d',ROOT],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
U='http://localhost:8765/index.html'; results=[]
def check(name,ok): results.append(bool(ok)); print('PASS' if ok else 'FAIL',name)
LS=lambda pg,k: json.loads(pg.evaluate(f"localStorage.getItem('{k}')") or 'null')
with sync_playwright() as p:
    b=p.chromium.launch()
    def fresh(**kw):
        c=b.new_context(accept_downloads=True,**kw); pg=c.new_page(); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)+' || '+(e.stack or ''))); pg.on('dialog',lambda d:d.accept()); pg.goto(U); return c,pg,errs
    c,pg,errs=fresh()
    # programs
    pg.click('#new-program-button'); pg.fill('#program-name','Push Day'); pg.fill('.name-input','Bench'); pg.fill('.sets-input','2'); pg.click('#save-button'); pg.reload()
    check('create program, survives refresh',[x['name'] for x in LS(pg,'programs')]==['Full Body','Push Day'])
    pg.click('.item:has-text("Push Day") >> text=Edit'); pg.fill('.reps-input','8'); pg.click('#save-button'); pg.reload()
    check('edit program',LS(pg,'programs')[1]['exercises'][0]['reps']==8)
    # reopen in new tab
    pg.close(); pg=c.new_page(); pg.on('pageerror',lambda e:errs.append(str(e)+' || '+(e.stack or ''))); pg.on('dialog',lambda d:d.accept()); pg.goto(U)
    check('close and reopen keeps data',pg.is_visible('h3:text("Push Day")'))
    # active workout
    start=lambda n: pg.click(f'.item:has-text("{n}") >> button:text-is("Start")')
    start('Push Day'); pg.fill('#reps-input','7'); pg.fill('#weight-input','42.5'); pg.click('#done-set-button')
    s=LS(pg,'activeWorkout'); check('set auto-saved with reps and weight',s['sets'][0]['reps']==7 and s['sets'][0]['weight']==42.5 and s['setNumber']==2)
    time.sleep(1.2); pg.reload()
    check('refresh offers recovery',pg.is_visible('text=Resume Workout') and not LS(pg,'workoutLog'))
    start('Full Body'); check('starting another does not overwrite',LS(pg,'activeWorkout')['program']['name']=='Push Day' and pg.is_hidden('#workout-screen'))
    pg.click('text=Resume Workout'); check('resume restores set and running rest',pg.inner_text('#set-info').lower().startswith('next: set 2') and pg.inner_text('#timer-label').lower()=='resting')
    left=pg.inner_text('#timer'); check('rest time kept counting while reloading',left<'1:00')
    pg.click('#pause-button'); paused=pg.inner_text('#timer'); pg.reload(); pg.click('text=Resume Workout'); time.sleep(1)
    check('paused rest restored paused',pg.inner_text('#timer')==paused and pg.inner_text('#timer-label').lower()=='paused')
    pg.click('#skip-button'); pg.click('#done-set-button')
    log=LS(pg,'workoutLog'); check('completion saved once, session cleared',len(log)==1 and len(log[0]['sets'])==2 and LS(pg,'activeWorkout') is None and list(LS(pg,'history').values())==['Push Day'])
    # restart / discard / quit
    start('Full Body'); pg.click('#done-set-button'); pg.reload(); pg.click('text=Restart Workout'); pg.click('text=Yes, restart')
    check('restart begins at set 1',LS(pg,'activeWorkout')['setsFinished']==0 and pg.is_visible('#workout-screen'))
    pg.reload(); pg.click('text=Discard Workout'); pg.click('text=Yes, discard')
    check('discard keeps history',LS(pg,'activeWorkout') is None and len(LS(pg,'workoutLog'))==1)
    start('Full Body'); pg.click('#quit-button'); pg.click('#confirm-quit-button')
    check('quit clears unfinished workout',LS(pg,'activeWorkout') is None)
    start('Push Day'); pg.click('#done-set-button'); pg.click('#skip-button'); pg.click('#done-set-button')
    check('second workout same day is kept',len(LS(pg,'workoutLog'))==2)
    # backup
    pg.click('#settings-button'); pg.set_input_files('#set-file',[]) if False else None
    with pg.expect_download() as d: pg.click('#export-button')
    path=d.value.path(); text=open(path).read(); bk=json.loads(text)
    check('export contains data',bk['app']=='WorkoutTracker' and len(bk['data']['workoutLog'])==2 and len(bk['data']['programs'])==2)
    c2,q,e2=fresh(); q.click('#settings-button')
    def up(body): q.set_input_files('#import-file',files=[{'name':'b.json','mimeType':'application/json','buffer':body.encode()}]); time.sleep(.3)
    before=q.evaluate("JSON.stringify(localStorage)")
    bad=json.loads(text); bad['data']['programs'][0]['exercises']='x'
    dmg=json.loads(text); dmg['data']['workoutLog'][0]['sets']=None
    ver=json.loads(text); ver['backupVersion']=99
    for label,body in [('not JSON','{oops'),('other JSON','{"a":1}'),('bad program',json.dumps(bad)),('bad log',json.dumps(dmg)),('wrong version',json.dumps(ver))]:
        up(body); check('rejects '+label,q.is_hidden('#import-confirm') and q.inner_text('#backup-status') and q.evaluate("JSON.stringify(localStorage)")==before)
    up(text); q.click('#import-no'); check('cancel changes nothing',q.evaluate("JSON.stringify(localStorage)")==before)
    up(text)
    with q.expect_navigation(): q.click('#import-yes')
    check('restore on a fresh browser',len(LS(q,'workoutLog'))==2 and q.is_visible('h3:text("Push Day")'))
    # custom sound round trip
    wav=b'RIFF'+(36+800).to_bytes(4,'little')+b'WAVEfmt '+bytes([16,0,0,0,1,0,1,0,64,31,0,0,64,31,0,0,1,0,8,0])+b'data'+(800).to_bytes(4,'little')+bytes([128])*800
    q.click('#settings-button'); q.select_option('#set-tone','custom'); q.set_input_files('#set-file',files=[{'name':'t.wav','mimeType':'audio/wav','buffer':wav}]); time.sleep(.8)
    with q.expect_download() as d: q.click('#export-button')
    snd=open(d.value.path()).read(); c3,r,e3=fresh(); r.click('#settings-button'); r.set_input_files('#import-file',files=[{'name':'b.json','mimeType':'application/json','buffer':snd.encode()}]); time.sleep(.3)
    with r.expect_navigation(): r.click('#import-yes')
    time.sleep(.5); r.click('#settings-button'); check('custom sound restored','t.wav' in r.inner_text('#custom-status'))
    check('no page errors',not (errs+e2+e3))
    # damaged and failing storage
    c4,s4,e4=fresh(); s4.evaluate("localStorage.setItem('programs','[{broken')"); s4.reload()
    keys=s4.evaluate("Object.keys(localStorage)"); k=[x for x in keys if x.startswith('damaged:programs')]
    check('damaged data is copied and reported',k and s4.evaluate(f"localStorage.getItem('{k[0]}')")=='[{broken' and s4.is_visible('#storage-notice'))
    for bad in ['{}','[null]','[{"name":"A","exercises":[null]}]']:
        s4.evaluate("v=>localStorage.setItem('programs',v)",bad); s4.reload()
    s4.evaluate("localStorage.setItem('weekPlan','5');localStorage.setItem('workoutLog','{');localStorage.setItem('activeWorkout','{\"id\":1}')"); s4.reload()
    check('wrong shapes do not crash',not e4 and s4.is_visible('#week-plan'))
    s4.evaluate("localStorage.clear()"); s4.reload(); s4.click('.item button:text-is("Start")')
    s4.evaluate("()=>{Storage.prototype.setItem=function(){throw new DOMException('full','QuotaExceededError')}}")
    for i in range(6):
        s4.click('#done-set-button')
        if s4.is_visible('#skip-button'): s4.click('#skip-button')
    check('quota: finish fails visibly, workout kept on screen',s4.is_visible('#workout-screen') and 'NOT saved' in s4.inner_text('#storage-notice'))
    # layout
    for w,h in [(320,640),(390,844),(768,1024),(1366,768),(1920,1080)]:
        c5,m,e5=fresh(viewport={'width':w,'height':h})
        over=lambda: m.evaluate("document.documentElement.scrollWidth>innerWidth")
        bad=[over()]; m.click('.item button:text-is("Start")'); bad.append(over()); m.reload(); bad.append(over()); m.click('#settings-button'); bad.append(over())
        check(f'no horizontal overflow {w}px',not any(bad) and not e5)
        pass
    c6,t1,e6=fresh(); t2=c6.new_page(); t2.goto(U)
    t1.click('.item button:text-is("Start")'); time.sleep(.5)
    t2.evaluate("localStorage.setItem('programs',JSON.stringify([{name:'Other',exercises:[{name:'x',sets:1,reps:1,rest:0}]}]))"); time.sleep(.5)
    check('second tab change: busy tab warns and stops saving','another tab' in t1.inner_text('#storage-notice') and not e6)
    b.close()
srv.terminate(); print(sum(results),'/',len(results),'passed')
