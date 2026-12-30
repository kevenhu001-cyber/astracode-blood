#!/usr/bin/env python3
"""Compare the reasoning browser CSS contract with generated-source expectations."""
import json,sys

def close(a,b,tol=0.51):return abs(a-b)<=tol
def main():
    data=json.load(open(sys.argv[1]))
    spec={
      'contentTopPadding':12,
      'contentMarginLeft':8,
      'contentTextInset':23,
      'contentLineHeight':21,
      'contentMaxHeight':240,
    }
    if len(sys.argv)>2:
        spec=json.load(open(sys.argv[2]))['extractedSpec']
    line_height=spec['contentLineHeight']
    expected_text_height=line_height*3
    derived=data['derived']
    scroll=data['scrollStyle']
    checks=[
      {'name':'browser_summary_height','actual':data['summaryRow']['height'],'expected':line_height,'pass':close(data['summaryRow']['height'],line_height)},
      {'name':'browser_content_top_gap','actual':derived['contentTopGap'],'expected':spec['contentTopPadding'],'pass':close(derived['contentTopGap'],spec['contentTopPadding'])},
      {'name':'browser_guide_x','actual':derived['guideX'],'expected':spec['contentMarginLeft'],'pass':close(derived['guideX'],spec['contentMarginLeft'])},
      {'name':'browser_text_left','actual':data['reasoningText']['left'],'expected':spec['contentTextInset'],'pass':close(data['reasoningText']['left'],spec['contentTextInset'])},
      {'name':'browser_text_height','actual':derived['textHeight'],'expected':expected_text_height,'pass':close(derived['textHeight'],expected_text_height)},
      {'name':'browser_line_count','actual':derived['lineCount'],'expected':3,'pass':close(derived['lineCount'],3)},
      {'name':'browser_line_height','actual':scroll['lineHeight'],'expected':f'{line_height:g}px','pass':scroll['lineHeight']==f'{line_height:g}px'},
      {'name':'browser_max_height','actual':scroll['maxHeight'],'expected':f"{spec['contentMaxHeight']:g}px",'pass':scroll['maxHeight']==f"{spec['contentMaxHeight']:g}px"},
      {'name':'browser_subtlest_color','actual':scroll['color'],'expected':'rgba(212, 212, 212, 0.3)','pass':scroll['color']=='rgba(212, 212, 212, 0.3)'},
    ]
    passed=sum(1 for c in checks if c['pass'])
    json.dump({'checks':checks,'passed':passed,'total':len(checks)},sys.stdout,indent=2)
    sys.stdout.write('\n')
    sys.exit(0 if passed==len(checks) else 1)
if __name__=='__main__':main()
