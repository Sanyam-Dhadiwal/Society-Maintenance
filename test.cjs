const axios = require('axios');
async function test() {
  try {
    const res = await axios.post('http://localhost:3000/api/v1/auth/login', {
      username: 'admin@society.com',
      password: 'admin123'
    });
    console.log("Token:", res.data.access_token);
    
    // get members
    const memRes = await axios.get('http://localhost:3000/api/v1/admin/members', { headers: { Authorization: `Bearer ${res.data.access_token}` } });
    console.log("Members:", memRes.data);
    
    const putRes = await axios.put(`http://localhost:3000/api/v1/admin/members/${memRes.data[0].id}/role`, { role: 'admin' }, { headers: { Authorization: `Bearer ${res.data.access_token}` } });
    console.log("Put res:", putRes.data);
  } catch (e) {
    console.log("Error:", e.response?.data);
  }
}
test();
