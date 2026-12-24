const q = document.createElement('iframe');
q.src = chrome.runtime.getURL('quadro.html');
q.style.cssText = 'position:fixed;right:30px;top:80px;width:40px;height:40px;border:0;z-index:99';
document.body?.append(q);
