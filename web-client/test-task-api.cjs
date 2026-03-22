const http = require('http');

// Login first
const loginData = JSON.stringify({ username: 'admin', password: 'admin123' });
const loginOptions = {
  hostname: '127.0.0.1', port: 8080, path: '/api/v1/auth/login',
  method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': loginData.length }
};

const req1 = http.request(loginOptions, res1 => {
  let data = '';
  res1.on('data', chunk => data += chunk);
  res1.on('end', () => {
    const body = JSON.parse(data);
    const token = body.data?.token;
    if (!token) { console.log('Login failed:', body); return; }
    console.log('[OK] Token obtained');

    // Create a task
    const taskData = JSON.stringify({ title: 'Test Task', description: 'Test' });
    const createOptions = {
      hostname: '127.0.0.1', port: 8080, path: '/api/v1/tasks',
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(taskData), 'Authorization': `Bearer ${token}` }
    };
    const req2 = http.request(createOptions, res2 => {
      let taskData2 = '';
      res2.on('data', chunk => taskData2 += chunk);
      res2.on('end', () => {
        console.log('Task create status:', res2.statusCode);
        console.log('Task create response:', taskData2.substring(0, 500));
      });
    });
    req2.write(taskData);
    req2.end();
  });
});
req1.write(loginData);
req1.end();
