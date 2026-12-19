#!/usr/bin/env python3
# 生成短语词书 phrases.json 与 TTS 清单 tts_phrases.json。
# 第一批：最高频短语动词（设计原定 200 条起步，本批为核心精选，后续追加 batch2）。
import json, re, os

# (phrase, 中释, 英英短释, 含变形例句, 例句中译)
ROWS = [
("get up", "起床；站起身", "to rise from bed; stand up", "She usually gets up at six.", "她通常六点起床。"),
("get on", "上（车、船）；进展", "to board a bus/train; make progress", "He got on the bus without a ticket.", "他没买票就上了公交。"),
("get off", "下（车、船）；离开", "to leave a vehicle", "She got off at the next stop.", "她在下一站下车。"),
("get over", "从…恢复；克服", "to recover from; overcome", "It took her weeks to get over the flu.", "她花了几周才从流感中恢复过来。"),
("get along with", "与…相处融洽", "to have a good relationship with", "I get along well with my coworkers.", "我和同事相处得很好。"),
("get back", "回来；归还", "to return; give back", "When did you get back home?", "你什么时候回的家？"),
("get through", "完成；通过；接通电话", "to finish; reach by phone", "I finally got through the report.", "我终于写完了报告。"),
("give up", "放弃；认输", "to stop trying; quit", "Don't give up halfway.", "别半途而废。"),
("give away", "赠送；泄露（秘密）", "to give for free; reveal", "He gave away his old books.", "他把旧书送人了。"),
("give out", "分发；耗尽", "to distribute; run out", "The teacher gave out the papers.", "老师分发了试卷。"),
("give in", "屈服；让步", "to yield; stop resisting", "He refused to give in to pressure.", "他拒绝向压力屈服。"),
("look after", "照顾；照看", "to take care of", "She looks after her little brother.", "她照顾弟弟。"),
("look for", "寻找", "to search for", "I'm looking for my keys.", "我在找钥匙。"),
("look forward to", "期待；盼望", "to anticipate eagerly", "We look forward to the holiday.", "我们期待着假期。"),
("look up", "查阅；（情况）好转", "to search in a reference; improve", "Look up the word in the dictionary.", "去词典里查这个词。"),
("look out", "小心；留神", "to be careful; watch out", "Look out! A car is coming.", "小心！有车过来了。"),
("look into", "调查；研究", "to investigate", "They are looking into the accident.", "他们正在调查这起事故。"),
("take off", "（飞机）起飞；脱下", "to leave the ground; remove clothing", "The plane took off on time.", "飞机准点起飞。"),
("take on", "承担（工作）；聘用", "to accept work; hire", "She took on extra responsibilities.", "她承担了额外的职责。"),
("take over", "接管；接任", "to take control of", "He took over the company from his father.", "他从父亲手里接管了公司。"),
("take after", "（长相）像长辈", "to resemble a relative", "She takes after her mother.", "她长得像她母亲。"),
("take up", "开始从事（爱好）；占据", "to start a hobby; occupy space", "He took up running last year.", "他去年开始跑步。"),
("put on", "穿上；上演", "to dress in; stage", "Put on your coat.", "穿上外套。"),
("put off", "推迟；拖延", "to postpone", "They put off the meeting till Friday.", "他们把会议推迟到了周五。"),
("put away", "收好；存起", "to store neatly", "Put away your toys.", "把玩具收好。"),
("put out", "扑灭；熄灭", "to extinguish", "Firefighters put out the fire.", "消防员扑灭了火。"),
("turn on", "打开（电器）", "to switch on", "Turn on the light, please.", "请开灯。"),
("turn off", "关掉（电器）", "to switch off", "Turn off the TV before bed.", "睡前关掉电视。"),
("turn up", "调大（音量）；出现", "to increase volume; arrive", "Turn up the music.", "把音乐调大些。"),
("turn down", "调小；拒绝（提议）", "to lower; refuse", "She turned down the job offer.", "她拒绝了那份工作。"),
("turn out", "结果是；证明是", "to prove to be", "The party turned out great.", "聚会结果很棒。"),
("find out", "查明；发现", "to discover", "Find out when the train leaves.", "查一下火车几点发车。"),
("work out", "锻炼；解决；算出", "to exercise; solve", "I work out three times a week.", "我每周锻炼三次。"),
("break down", "出故障；（身体）垮掉", "to stop working; collapse", "My car broke down on the way.", "我的车在路上抛锚了。"),
("break up", "分手；解散", "to end a relationship; separate", "They broke up last month.", "他们上个月分手了。"),
("break out", "（战争、火灾）突然爆发", "to start suddenly", "A fire broke out at night.", "夜里发生了火灾。"),
("set up", "建立；搭建", "to establish; assemble", "They set up a small shop.", "他们开了一家小店。"),
("set off", "出发；动身", "to depart; begin a journey", "We set off at dawn.", "我们天一亮就出发了。"),
("pick up", "捡起；接人；（偶然）学会", "to lift; collect; learn informally", "I'll pick you up at seven.", "我七点来接你。"),
("pick out", "挑选；认出", "to choose; identify", "She picked out a blue dress.", "她挑了一条蓝裙子。"),
("come up with", "想出（主意、办法）", "to think of an idea", "He came up with a good plan.", "他想出了一个好计划。"),
("come across", "偶然遇见；碰到", "to find by chance", "I came across an old photo.", "我偶然翻到一张旧照片。"),
("come out", "出版；问世", "to be published; appear", "Her new book came out last month.", "她的新书上月出版了。"),
("go on", "继续；发生", "to continue; happen", "What's going on here?", "这里发生什么事了？"),
("go out", "外出（社交）；（火）熄灭", "to leave home; stop burning", "Let's go out tonight.", "今晚我们出去吧。"),
("go over", "复习；仔细检查", "to review; examine", "Let's go over the plan again.", "我们再把计划过一遍。"),
("go through", "经历；浏览", "to experience; examine", "She went through a hard time.", "她经历了一段艰难时期。"),
("run out of", "用完；耗尽", "to have no more of", "We've run out of milk.", "我们的牛奶喝完了。"),
("run into", "偶遇；撞上", "to meet by chance; collide", "I ran into an old friend.", "我碰到一位老朋友。"),
("make up", "编造；和好；化妆", "to invent; reconcile; put makeup on", "They made up after the fight.", "争吵之后他们和好了。"),
("make up for", "弥补；补偿", "to compensate for", "Hard work makes up for lack of talent.", "勤奋可以弥补天赋的不足。"),
("bring up", "抚养；提起（话题）", "to raise a child; mention", "She was brought up in the country.", "她在乡下长大。"),
("carry out", "执行；实施", "to perform; complete", "They carried out the plan successfully.", "他们成功实施了计划。"),
("keep on", "继续（做某事）", "to continue doing", "He kept on working late.", "他一直工作到很晚。"),
("cut down", "砍倒；削减（数量）", "to fell; reduce", "Cut down on sugar.", "少吃糖。"),
("drop out", "退学；退出（比赛）", "to leave school or a competition", "He dropped out of college.", "他从大学退学了。"),
("fill out", "填写（表格）", "to complete a form", "Fill out this form, please.", "请填写这张表。"),
("hold on", "稍等；坚持住", "to wait; persevere", "Hold on a moment, please.", "请稍等一下。"),
("pass away", "去世（委婉）", "to die (polite)", "His grandfather passed away last year.", "他祖父去年去世了。"),
("point out", "指出；点明", "to indicate; mention", "She pointed out my mistake.", "她指出了我的错误。"),
("show up", "出现；露面", "to arrive; appear", "He finally showed up at nine.", "他九点才终于露面。"),
("wake up", "醒来；叫醒", "to stop sleeping", "I woke up early today.", "我今天醒得早。"),
("watch out", "当心；提防", "to be cautious", "Watch out for the ice.", "当心地面结冰。"),
("write down", "写下；记下", "to record in writing", "Write down the address.", "把地址写下来。"),
("ask for", "请求；索要", "to request", "He asked for help.", "他请求帮助。"),
("bring about", "导致；引起", "to cause", "The war brought about great changes.", "战争带来了巨大的变化。"),
("come back", "回来；返回", "to return", "Come back soon.", "早点回来。"),
("go back", "返回；回到", "to go back", "Let's go back home.", "我们回家吧。"),
("look back", "回顾；回首", "to think about the past", "She looked back on her school days.", "她回顾自己的学生时代。"),
]

def slug(p):
    return re.sub(r'[^a-z]+', '_', p.lower()).strip('_')

book=[]; tts=[]
for phrase,meaning,gloss,example,translation in ROWS:
    sid="ph_"+slug(phrase)
    book.append({
        "id": sid, "word": phrase, "meaning": meaning, "gloss": gloss,
        "example": example, "translation": translation,
        "category": "phrasal", "pack": "phrases",
    })
    tts.append({"id": sid, "kind": "phrase", "text": phrase, "note": meaning})

root=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
books=os.path.join(root,"godot/data/books")
os.makedirs(books,exist_ok=True)
with open(os.path.join(books,"phrases.json"),"w",encoding="utf-8") as f:
    json.dump(book,f,ensure_ascii=False,indent=1)
with open(os.path.join(root,"tools/tts_phrases.json"),"w",encoding="utf-8") as f:
    json.dump(tts,f,ensure_ascii=False,indent=1)
print("phrases:",len(book),"| tts list:",len(tts))
