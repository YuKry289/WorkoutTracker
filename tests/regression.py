import json, os, time
from playwright.sync_api import sync_playwright
U='file://'+os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','index.html'); res=[]
def check(n,ok): res.append(bool(ok)); print('PASS' if ok else 'FAIL',n)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('dialog',lambda d:d.accept()); pg.goto(U)
    old={'programs':[{'name':'Legs','category':'legs','photo':'images/legs/legs-2.jpg','exercises':[{'name':'Squat','sets':1,'reps':5,'rest':2}]}],
      'weekPlan':['','Legs','__rest__','','Legs','',''],'history':{'2026-12-28':'Legs'},'dayChanges':{'2027-01-03':'__rest__'},
      'settings':{'theme':'light','increment':30,'volume':40,'autoStart':True,'continuous':True}}
    pg.evaluate("d=>{localStorage.clear();for(const k in d)localStorage.setItem(k,JSON.stringify(d[k]))}",old); pg.reload()
    got=pg.evaluate("({programs,weekPlan,history:history_,dayChanges,add:settings.addSeconds,vol:settings.volume})")
    check('old data loads unchanged',all(got[k]==old[k] for k in ['programs','weekPlan','history','dayChanges']) and got['add']==30 and got['vol']==40)
    check('light theme applied',pg.evaluate("document.documentElement.classList.contains('light')"))
    pg.click('#settings-button'); pg.select_option('#set-theme','dark'); pg.click('#set-estimate'); pg.click('#test-tone'); pg.click('#test-tone'); pg.click('#close-settings'); pg.reload()
    check('settings persist',pg.evaluate("settings.theme=='dark' && !settings.showEstimate"))
    m=pg.inner_text('#month-title'); pg.click('.month-row button >> nth=0'); other=pg.inner_text('#month-title'); pg.click('.month-row button >> nth=1')
    check('month navigation',m!=other and pg.inner_text('#month-title')==m)
    pg.select_option('#week-plan select >> nth=4','Legs'); pg.select_option('#day-select','__rest__'); pg.reload()
    check('weekly plan and single-date change persist',pg.evaluate("weekPlan[5]=='Legs' && dayChanges[dateKey(new Date())]=='__rest__'"))
    pg.click('.shuffle-button'); pg.click('.link-button'); pg.click('.day-picker button >> nth=2')
    check('shuffle and day picker',pg.evaluate("weekPlan[3]=='Legs'"))
    pg.click('.item >> text=Edit'); pg.fill('#program-name','Lower'); pg.click('#add-exercise-button'); pg.fill('.name-input >> nth=1','Lunge'); pg.click('.up-button >> nth=1'); pg.click('#save-button')
    check('rename, add and reorder',pg.evaluate("programs[0].name=='Lower' && programs[0].exercises[0].name=='Lunge' && weekPlan[3]=='Lower' && history_['2026-12-28']=='Lower'"))
    pg.click('.item button:text-is("Start")'); pg.click('#done-set-button'); pg.click('#add-time-button'); pg.click('#subtract-time-button')
    pg.click('#pause-button'); pg.click('#pause-button'); pg.click('#skip-button')
    pg.click('#quit-button'); pg.click('#keep-button'); check('rest controls and keep going',pg.is_visible('#workout-screen'))
    pg.click('#quit-button'); pg.click('#confirm-quit-button')
    pg.evaluate("programs[0].exercises.forEach(e=>e.rest=2); showHome()")
    pg.click('.item button:text-is("Start")'); pg.click('#done-set-button'); time.sleep(2.6)
    check('alarm rings after rest',pg.is_visible('#stop-alarm-button')); pg.click('#stop-alarm-button'); check('stop alarm returns to work',pg.is_visible('#done-set-button'))
    pg.click('#quit-button'); pg.click('#confirm-quit-button')
    pg.click('.item >> button:text-is("Delete")'); pg.click('button:text-is("Yes")'); pg.reload()
    check('delete program persists',pg.evaluate("programs.length==0"))
    check('no page errors',not errs); print(errs)
    b.close()
print(sum(res),'/',len(res),'passed')
