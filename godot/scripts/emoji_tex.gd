extends RefCounted
# 图示取自 Twemoji（CC-BY 4.0，见 assets/emoji/LICENSE.md），随包分发。
# 文件名是码位的十六进制串，变体选择符 U+FE0F 不计入文件名。
static var _cache:={}

static func path_for(ch:String) -> String:
	var parts:PackedStringArray=[]
	for i in ch.length():
		var code=ch.unicode_at(i)
		if code==0xFE0F or code==0xFE0E:continue
		parts.append("%x" % code)
	return "res://assets/emoji/%s.png" % "-".join(parts)

static func tex(ch:String) -> Texture2D:
	if ch.is_empty():return null
	if _cache.has(ch):return _cache[ch]
	var path=path_for(ch)
	var loaded:Texture2D=load(path) if ResourceLoader.exists(path) else null
	_cache[ch]=loaded
	return loaded