const axios = require('axios');
async function test() {
  try {
    const res = await axios.post('http://localhost:3000/api/v1/auth/login', {
      username: 'admin@society.com',
      password: 'admin123'
    });
    const putRes = await axios.put(`http://localhost:3000/api/v1/admin/members/2/role`, { role: 'admin' }, { headers: { Authorization: `Bearer ${res.data.access_token}` } });
    console.log("Put res:", putRes.data);
  } catch (e) {
    console.log("Error:", e.response?.data || e.message);
  }
}
test();
