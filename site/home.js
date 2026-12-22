'use strict';
// Run before the menu is parsed. A tap while the deferred bundles are still
// downloading must not follow a link to another HTML document in a Web Clip.
(function(){
 if(typeof window==='undefined'||typeof location==='undefined'||!/^https?:$/.test(location.protocol))return;
 const entry=new URL(location.href);
 const launch=entry.searchParams.get('launch')==='home';
 const inApp=window.navigator?.standalone===true||window.matchMedia?.('(display-mode: standalone)').matches;
 if(!inApp&&!launch&&!entry.searchParams.has('app'))return;
 let queued;
 function hold(event){
   if(event.defaultPrevented||event.button!==0)return;
   const link=event.target.closest?.('#site-menu a[href]');
   if(!link)return;
   event.preventDefault();
   queued=link;
 }
 document.addEventListener('click',hold,true);
 document.documentElement.classList.add('app-standalone');
 window.HansHome=function(root,pages,pageOf){
   // Keep the installed document pathname fixed. Resolve the selected view
   // locally, leaving native fragments free for details and talent links.
   function address(route){
     const url=new URL(route,root);
     const page=pageOf(url,root);
     if(!page)throw Error('未知的圖鑑頁面');
     const shell=new URL(entry.pathname,root);
     shell.search='?app='+page+(url.search?'&'+url.search.slice(1):'');
     shell.hash=url.hash;
     return shell.href;
   }
   function current(){
     const url=new URL(location.href);
     const page=url.searchParams.get('app');
     if(pages.includes(page))url.pathname=root.pathname+page+'.html';
     url.searchParams.delete('app');
     url.searchParams.delete('launch');
     return url;
   }
   function release(){
     document.removeEventListener('click',hold,true);
     const link=queued;queued=null;
     return link;
   }
   return {address,current,release,resume:launch||inApp&&!entry.search&&!entry.hash};
 };
})();
