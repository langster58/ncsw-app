"""Native Directus Insights for the Audiofrog installation. Validate all panel queries."""
from setup import *
from urllib.parse import urlencode
def build():
    assert get('users/me')['status']=='active'
    dashboard=uid('insights')
    if not get('dashboards?filter[id][_eq]='+dashboard):
        post('dashboards',dict(id=dashboard,name='A-pillar fabrication · Audiofrog',icon='insights',note='Attributed completed orders. Add parts and installation for revenue. See Workshop Studio for net contribution and missing costs.'))
    current={p['id'] for p in get('panels?fields=id&filter[dashboard][_eq]='+dashboard)}
    def metric(n,title,collection,filter,field=None):
        func='sum' if field else 'count'
        options=dict(collection=collection,filter=filter,field=field or 'id',function=func)
        if field:options['prefix']='$'
        data=get('items/'+collection+'?'+urlencode({'filter':json.dumps(filter),'aggregate['+func+']':field or 'id'}))
        print(title,data,flush=True)
        key=uid('metric-%d'%n)
        item=dict(dashboard=dashboard,name=title,icon='payments' if field else 'insights',type='metric',show_header=True,position_x=1+(n%3)*9,position_y=1+(n//3)*6,width=9,height=6,options=options)
        if key in current:patch('panels/'+key,item)
        else:post('panels',dict(id=key,**item))
    target={'content':{'example':{'_eq':example}}}
    source={'publication':target,'status':{'_neq':'spam'}}
    orders={'marketing_enquiry':source,'status':{'_eq':'completed'}}
    priced={**orders,'final_parts_price':{'_nnull':True},'final_install_price':{'_nnull':True}}
    metric(0,'Tracked visits','marketing_visits',{'publication':target})
    metric(1,'Enquiries','marketing_enquiries',source)
    metric(2,'Completed orders','orders',orders)
    metric(3,'Final parts revenue','orders',priced,'final_parts_price')
    metric(4,'Final installation revenue','orders',priced,'final_install_price')
    metric(5,'Missing final prices','orders',{**orders,'_or':[{'final_parts_price':{'_null':True}},{'final_install_price':{'_null':True}}]})
    for i,ch in enumerate(['instagram','youtube','tiktok','facebook']):
        metric(i+6,ch.title()+' enquiries','marketing_enquiries',{**source,'publication':{**target,'channel':{'_eq':ch}}})
    metric(10,'Published posts','social_publications',{**target,'status':{'_eq':'published'}})
    metric(11,'Open quotes','orders',{'marketing_enquiry':source,'status':{'_eq':'quoted'}})
    print('dashboard',dashboard)
if __name__=='__main__':build()
