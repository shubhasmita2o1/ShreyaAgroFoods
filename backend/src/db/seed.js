import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { fileURLToPath } from 'url';
import { pool, withTransaction } from '../config/db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function daysFromToday(offsetDays) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function isoTsDaysOffset(offsetDays, hour = 9, minute = 30) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

export async function runSeed({ reset = true } = {}) {
  const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await pool.query(schemaSql);

  const passwordHash = await bcrypt.hash('Shreya@2026', 10);

  await withTransaction(async (client) => {
    if (reset) {
      await client.query(`
        TRUNCATE TABLE
          audit_logs, notifications, field_visits, leave_requests, attendance_records,
          sales_returns, payments, invoices, dispatch_items, dispatches,
          sales_order_items, sales_orders, job_work_orders, production_orders,
          bom_headers, grn_items, grns, purchase_order_items, purchase_orders,
          purchase_requests, suppliers, stock_verifications, replenishment_requests,
          stock_transfer_items, stock_transfers, inventory_ledger, inventory_batches,
          products, users, employees, distributors, locations
        RESTART IDENTITY CASCADE
      `);
    }

    // 1. PLANT (1) + C&F (5) + SS (10)
    const plantRes = await client.query(
      `INSERT INTO locations
        (code, name, type, business_name, gstin, contact_person, mobile, email, address, city, state, pin_code, territory, warehouse_area_sqft, capacity_cartons, latitude, longitude)
       VALUES
        ('PLT-IND-01', 'Shreya Agro Central Manufacturing Plant', 'PLANT', 'Shreya Agro Foods Ltd. - Indore Unit', '23AABCS1429B1Z1', 'Rajeshwar Kulkarni', '+91-9826011200', 'plant.indore@shreyaagro.in', 'Plot 42, Industrial Area Sector-3, Pithampur', 'Indore', 'Madhya Pradesh', '454775', 'Central Manufacturing', 65000, 120000, 22.6152, 75.6791)
       RETURNING id`
    );
    const plantId = plantRes.rows[0].id;

    const cnfData = [
      ['CNF-DEL-01', 'North India C&F - Kundli', 'CNF', 'Shreya North Logistics LLP', '06AABCS1429B1Z2', 'Vikramaditya Malhotra', '+91-9811045201', 'cnf.north@shreyaagro.in', 'Plot 18, HSIIDC Food Park, Kundli', 'Sonipat', 'Haryana', '131028', 'North Zone (Delhi NCR, UP, HR, PB)', 38000, 60000, 28.8851, 77.1254],
      ['CNF-MUM-02', 'West India C&F - Bhiwandi', 'CNF', 'Mahalaxmi Agro Warehousing Pvt Ltd', '27AABCS1429B1Z3', 'Prashant Deshmukh', '+91-9820133402', 'cnf.west@shreyaagro.in', 'Gala 12-16, Arihant Logistics Park, Bhiwandi', 'Thane', 'Maharashtra', '421302', 'West Zone (MH, Goa)', 42000, 68000, 19.2813, 73.0483],
      ['CNF-BLR-03', 'South India C&F - Nelamangala', 'CNF', 'Kaveri Cold & Dry Depots Pvt Ltd', '29AABCS1429B1Z4', 'Karthik Subramanian', '+91-9845022803', 'cnf.south@shreyaagro.in', 'Survey 84, Tumkur Road Logistics Hub, Nelamangala', 'Bengaluru', 'Karnataka', '562123', 'South Zone (KA, TN, AP, TS)', 35000, 52000, 13.0994, 77.3941],
      ['CNF-KOL-04', 'East India C&F - Dankuni', 'CNF', 'Bengal Agro Supply Chain Co.', '19AABCS1429B1Z5', 'Subhashis Chatterjee', '+91-9830155904', 'cnf.east@shreyaagro.in', 'NH-2 Freight Terminal, Dankuni', 'Howrah', 'West Bengal', '712311', 'East Zone (WB, OR, BR, JH)', 30000, 48000, 22.6776, 88.2943],
      ['CNF-AMD-05', 'Gujarat C&F - Changodar', 'CNF', 'Sardar Patel Agro Carriers', '24AABCS1429B1Z6', 'Harshvardhan Patel', '+91-9825066105', 'cnf.guj@shreyaagro.in', 'Block C, Bavla-Changodar Industrial Zone', 'Ahmedabad', 'Gujarat', '382213', 'Gujarat & Rajasthan', 32000, 50000, 22.9221, 72.4265],
    ];

    const cnfIds = [];
    for (const c of cnfData) {
      const r = await client.query(
        `INSERT INTO locations (code, name, type, business_name, gstin, contact_person, mobile, email, address, city, state, pin_code, territory, warehouse_area_sqft, capacity_cartons, latitude, longitude)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) RETURNING id`,
        c
      );
      cnfIds.push(r.rows[0].id);
    }

    const ssData = [
      ['SS-LKO-01', 'Awadh Super Stockist', 'SS', 'Awadh Agro Agencies', '09AAACA4412D1Z1', 'Anurag Tiwari', '+91-9415011221', 'ss.lucknow@shreyaagro.in', 'Transport Nagar Phase-2, Kanpur Road', 'Lucknow', 'Uttar Pradesh', '226012', 'Central & East UP', 12000, 18000, cnfIds[0], 185000, 1500000, 26.7844, 80.8926],
      ['SS-JAI-02', 'Rajputana Agro Distributors', 'SS', 'Rajputana Trading Corp', '08AAACR5519E1Z2', 'Mahendra Singh Rathore', '+91-9414022332', 'ss.jaipur@shreyaagro.in', 'F-44, Vishwakarma Industrial Area', 'Jaipur', 'Rajasthan', '302013', 'Jaipur & Ajmer Division', 11000, 16000, cnfIds[4], 142000, 1400000, 26.9855, 75.7745],
      ['SS-PUN-03', 'Sahyadri Super Stockist', 'SS', 'Sahyadri Consumer Foods', '27AAACS6621F1Z3', 'Milind Joshi', '+91-9822033443', 'ss.pune@shreyaagro.in', 'Gate 119, Market Yard Gultekdi', 'Pune', 'Maharashtra', '411037', 'Pune & Satara Belt', 14000, 20000, cnfIds[1], 210000, 1800000, 18.4898, 73.8736],
      ['SS-NAG-04', 'Vidarbha Agro Hub', 'SS', 'Vidarbha Grain & Oil Agency', '27AAACV7732G1Z4', 'Nitin Gadkariya', '+91-9823044554', 'ss.nagpur@shreyaagro.in', 'Plot 7, Kalamna Market Yard', 'Nagpur', 'Maharashtra', '440008', 'Vidarbha & Chhattisgarh', 10500, 15000, cnfIds[1], 95000, 1200000, 21.1585, 79.1462],
      ['SS-SRT-05', 'Tapi Super Stockist', 'SS', 'Tapi FMCG Enterprises', '24AAACT8843H1Z5', 'Krunal Desai', '+91-9825155665', 'ss.surat@shreyaagro.in', 'Sachin GIDC Road No. 4', 'Surat', 'Gujarat', '394230', 'South Gujarat', 11500, 17500, cnfIds[4], 118000, 1500000, 21.0872, 72.8529],
      ['SS-IND-06', 'Malwa Super Stockist', 'SS', 'Malwa Harvest Foods', '23AAACM9954J1Z6', 'Deepak Patidar', '+91-9826266776', 'ss.indore@shreyaagro.in', 'Dewas Naka, Lasudia Mori', 'Indore', 'Madhya Pradesh', '452010', 'Malwa & Nimar', 12500, 18500, cnfIds[1], 76000, 1300000, 22.7858, 75.9082],
      ['SS-PAT-07', 'Magadh Agro Depot', 'SS', 'Magadh Consumer Supply', '10AAACM1165K1Z7', 'Alok Kumar Sinha', '+91-9431077887', 'ss.patna@shreyaagro.in', 'Zero Mile, Bypass Road, Pahari', 'Patna', 'Bihar', '800007', 'Patna & Gaya Zone', 9800, 14000, cnfIds[3], 164000, 1100000, 25.5889, 85.1846],
      ['SS-BBS-08', 'Kalinga Super Stockist', 'SS', 'Kalinga Foods & Spices', '21AAACK2276L1Z8', 'Satyajit Mohanty', '+91-9437088998', 'ss.bhubaneswar@shreyaagro.in', 'Mancheswar Industrial Estate, Sector B', 'Bhubaneswar', 'Odisha', '751010', 'Coastal Odisha', 9500, 13500, cnfIds[3], 88000, 1100000, 20.3036, 85.8535],
      ['SS-HYD-09', 'Deccan Super Stockist', 'SS', 'Deccan Agro Mart Pvt Ltd', '36AAACD3387M1Z9', 'Srinivas Reddy', '+91-9848099009', 'ss.hyderabad@shreyaagro.in', 'IDA Uppal, Nacharam Main Road', 'Hyderabad', 'Telangana', '500076', 'Telangana & Rayalaseema', 13000, 19500, cnfIds[2], 192000, 1600000, 17.4254, 78.5535],
      ['SS-MAA-10', 'Coromandel Agro Stockist', 'SS', 'Coromandel FMCG Logistics', '33AAACC4498N1Z0', 'Aravind Natarajan', '+91-9840010110', 'ss.chennai@shreyaagro.in', 'Madhavaram Truck Terminal Phase-1', 'Chennai', 'Tamil Nadu', '600110', 'North Tamil Nadu & Puducherry', 12200, 17800, cnfIds[2], 134000, 1500000, 13.1488, 80.2314],
    ];

    const ssIds = [];
    for (const s of ssData) {
      const r = await client.query(
        `INSERT INTO locations (code, name, type, business_name, gstin, contact_person, mobile, email, address, city, state, pin_code, territory, warehouse_area_sqft, capacity_cartons, parent_cnf_id, outstanding_balance, credit_limit, latitude, longitude)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20) RETURNING id`,
        s
      );
      ssIds.push(r.rows[0].id);
    }

    // 2. 30 DISTRIBUTORS
    const distributorSpecs = [
      ['DST-001', 'Gupta Provision & Mart', '09AABCG1001A1Z1', 'Ramesh Gupta', 'Lucknow', 'Uttar Pradesh', '226001', 'Lucknow Central', 0, 0, 'GOLD', 600000, 145000, 26.8467, 80.9462],
      ['DST-002', 'Gomti Wholesale Traders', '09AABCG1002A1Z2', 'Sanjay Agarwal', 'Lucknow', 'Uttar Pradesh', '226010', 'Gomti Nagar', 0, 0, 'STANDARD', 450000, 92000, 26.8501, 81.0031],
      ['DST-003', 'Kashi Food Agencies', '09AABCK1003A1Z3', 'Pradeep Mishra', 'Varanasi', 'Uttar Pradesh', '221001', 'Purvanchal East', 0, 0, 'STANDARD', 400000, 118000, 25.3176, 82.9739],
      ['DST-004', 'Pink City Agro Mart', '08AABCP1004B1Z4', 'Devendra Khandelwal', 'Jaipur', 'Rajasthan', '302001', 'Jaipur Walled City', 1, 4, 'GOLD', 550000, 210000, 26.9124, 75.7873],
      ['DST-005', 'Mewar Kirana Supply', '08AABCM1005B1Z5', 'Lokesh Jain', 'Udaipur', 'Rajasthan', '313001', 'Mewar South', 1, 4, 'STANDARD', 400000, 64000, 24.5854, 73.7125],
      ['DST-006', 'Marwar Grain Depot', '08AABCM1006B1Z6', 'Bhanwar Lal Bohra', 'Jodhpur', 'Rajasthan', '342001', 'Marwar West', 1, 4, 'WHOLESALE', 500000, 175000, 26.2389, 73.0243],
      ['DST-007', 'Deccan Grocers Pvt Ltd', '27AABCD1007C1Z7', 'Abhijeet Kulkarni', 'Pune', 'Maharashtra', '411004', 'Pune West', 2, 1, 'GOLD', 750000, 285000, 18.5204, 73.8567],
      ['DST-008', 'Peshwa Food Distributors', '27AABCP1008C1Z8', 'Suhas Deshpande', 'Pune', 'Maharashtra', '411028', 'Pune East', 2, 1, 'STANDARD', 500000, 132000, 18.5089, 73.9259],
      ['DST-009', 'Godavari FMCG Agencies', '27AABCG1009C1Z9', 'Pravin Shinde', 'Nashik', 'Maharashtra', '422001', 'North Maharashtra', 2, 1, 'STANDARD', 450000, 88000, 19.9975, 73.7898],
      ['DST-010', 'Orange City Traders', '27AABCO1010C1Z0', 'Rohan Daga', 'Nagpur', 'Maharashtra', '440002', 'Nagpur Metro', 3, 1, 'GOLD', 600000, 198000, 21.1458, 79.0882],
      ['DST-011', 'Amravati Agro Mart', '27AABCA1011C1Z1', 'Ganesh Ingle', 'Amravati', 'Maharashtra', '444601', 'West Vidarbha', 3, 1, 'STANDARD', 350000, 54000, 20.9320, 77.7523],
      ['DST-012', 'Raipur Spice & Grain', '22AABCR1012D1Z2', 'Vivek Agrawal', 'Raipur', 'Chhattisgarh', '492001', 'Raipur Basin', 3, 1, 'WHOLESALE', 500000, 162000, 21.2514, 81.6296],
      ['DST-013', 'Diamond City Foods', '24AABCD1013E1Z3', 'Jignesh Shah', 'Surat', 'Gujarat', '395003', 'Surat Urban', 4, 4, 'GOLD', 700000, 240000, 21.1702, 72.8311],
      ['DST-014', 'Bharuch Provision Hub', '24AABCB1014E1Z4', 'Paresh Mehta', 'Bharuch', 'Gujarat', '392001', 'Central Gujarat', 4, 4, 'STANDARD', 400000, 95000, 21.7051, 72.9959],
      ['DST-015', 'Saurashtra Agro Line', '24AABCS1015E1Z5', 'Ketan Jadeja', 'Rajkot', 'Gujarat', '360001', 'Saurashtra', 4, 4, 'WHOLESALE', 550000, 128000, 22.3039, 70.8022],
      ['DST-016', 'Holkar Food Mart', '23AABCH1016F1Z6', 'Manish Garg', 'Indore', 'Madhya Pradesh', '452001', 'Indore City', 5, 1, 'GOLD', 650000, 178000, 22.7196, 75.8577],
      ['DST-017', 'Bhopal Lake Distributors', '23AABCB1017F1Z7', 'Ashish Saxena', 'Bhopal', 'Madhya Pradesh', '462001', 'Bhopal Division', 5, 1, 'STANDARD', 450000, 112000, 23.2599, 77.4126],
      ['DST-018', 'Mahakal Agro Traders', '23AABCM1018F1Z8', 'Gaurav Sharma', 'Ujjain', 'Madhya Pradesh', '456001', 'Ujjain Zone', 5, 1, 'STANDARD', 380000, 48000, 23.1765, 75.7885],
      ['DST-019', 'Patliputra Wholesale Co.', '10AABCP1019G1Z9', 'Randhir Prasad', 'Patna', 'Bihar', '800001', 'Patna Central', 6, 3, 'GOLD', 550000, 265000, 25.5941, 85.1376],
      ['DST-020', 'Tirhut Food Agencies', '10AABCT1020G1Z0', 'Rakesh Jha', 'Muzaffarpur', 'Bihar', '842001', 'North Bihar', 6, 3, 'STANDARD', 400000, 140000, 26.1209, 85.3647],
      ['DST-021', 'Kosi Agro Supply', '10AABCK1021G1Z1', 'Niraj Verma', 'Bhagalpur', 'Bihar', '812001', 'East Bihar', 6, 3, 'STANDARD', 350000, 72000, 25.2425, 86.9842],
      ['DST-022', 'Utkal Super Distributors', '21AABCU1022H1Z2', 'Bikram Patnaik', 'Bhubaneswar', 'Odisha', '751001', 'Khordha-Cuttack', 7, 3, 'GOLD', 500000, 119000, 20.2961, 85.8245],
      ['DST-023', 'Silver City Provisions', '21AABCS1023H1Z3', 'Pravat Sahoo', 'Cuttack', 'Odisha', '753001', 'Cuttack Central', 7, 3, 'STANDARD', 420000, 86000, 20.4625, 85.8830],
      ['DST-024', 'Nizam Agro Agencies', '36AABCN1024J1Z4', 'Venkatesh Rao', 'Hyderabad', 'Telangana', '500001', 'Hyderabad South', 8, 2, 'GOLD', 800000, 315000, 17.3850, 78.4867],
      ['DST-025', 'Cyberabad Food Mart', '36AABCC1025J1Z5', 'Kiran Kumar Goud', 'Hyderabad', 'Telangana', '500081', 'Hyderabad West', 8, 2, 'STANDARD', 600000, 155000, 17.4486, 78.3908],
      ['DST-026', 'Kakatiya Wholesale Hub', '36AABCK1026J1Z6', 'Rameshwaram Naidu', 'Warangal', 'Telangana', '506002', 'North Telangana', 8, 2, 'WHOLESALE', 450000, 102000, 17.9689, 79.5941],
      ['DST-027', 'Marina FMCG Traders', '33AABCM1027K1Z7', 'Senthil Murugan', 'Chennai', 'Tamil Nadu', '600001', 'Chennai North', 9, 2, 'GOLD', 700000, 224000, 13.0827, 80.2707],
      ['DST-028', 'Adyar Consumer Supply', '33AABCA1028K1Z8', 'Lakshmi Narayanan', 'Chennai', 'Tamil Nadu', '600020', 'Chennai South', 9, 2, 'STANDARD', 500000, 114000, 13.0012, 80.2565],
      ['DST-029', 'Kovai Agro Distributors', '33AABCK1029K1Z9', 'Prakash Balasubramanian', 'Coimbatore', 'Tamil Nadu', '641001', 'Kongu Belt', 9, 2, 'WHOLESALE', 600000, 196000, 11.0168, 76.9558],
      ['DST-030', 'Capital NCR Distributors', '07AABCC1030L1Z0', 'Tarun Kapoor', 'New Delhi', 'Delhi', '110033', 'Delhi North & West', 0, 0, 'GOLD', 850000, 290000, 28.7041, 77.1025],
    ];

    const distributorIds = [];
    for (const d of distributorSpecs) {
      const r = await client.query(
        `INSERT INTO distributors
          (code, business_name, gstin, contact_person, mobile, email, address, city, state, pin_code, territory, assigned_ss_id, assigned_cnf_id, price_tier, credit_limit, outstanding_balance, payment_terms, latitude, longitude)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) RETURNING id`,
        [
          d[0], d[1], d[2], d[3], `+91-98100${String(10000 + distributorIds.length).slice(1)}`,
          `${d[0].toLowerCase()}@shreyadist.in`, `Shop ${12 + distributorIds.length}, Main Mandi Road, ${d[4]}`,
          d[4], d[5], d[6], d[7], ssIds[d[8]], cnfIds[d[9]], d[10], d[11], d[12], '30 Days Credit', d[13], d[14]
        ]
      );
      distributorIds.push(r.rows[0].id);
    }

    // 3. 20 EMPLOYEES (including 10 Sales Executives)
    // Insert Managers & HQ first so reporting_manager_id can reference them
    const mgmtEmployees = [
      ['EMP-001', 'Siddharth Sharma', 'Administration', 'Administration', 'VP Operations & ERP Admin', null, '+91-9811100001', 'siddharth.sharma@shreyaagro.in', 'Pan-India HQ', 'Maharashtra', 'Mumbai', '2020-04-01'],
      ['EMP-002', 'Meenakshi Iyer', 'Human Resources', 'HR', 'Head of HR & Compliance', 1, '+91-9811100002', 'meenakshi.iyer@shreyaagro.in', 'Pan-India HQ', 'Maharashtra', 'Mumbai', '2021-01-15'],
      ['EMP-003', 'Raghavendra Kulkarni', 'Inventory & Supply Chain', 'Operations', 'National Inventory Manager', 1, '+91-9811100003', 'raghavendra.k@shreyaagro.in', 'Pan-India Depots', 'Maharashtra', 'Thane', '2021-06-10'],
      ['EMP-004', 'Arvind Chauhan', 'Sales', 'Sales Manager', 'Regional Sales Manager - North', 1, '+91-9811100004', 'arvind.chauhan@shreyaagro.in', 'North Zone', 'Delhi', 'New Delhi', '2021-09-01'],
      ['EMP-005', 'Sneha Deshmukh', 'Sales', 'Sales Manager', 'Regional Sales Manager - West', 1, '+91-9811100005', 'sneha.deshmukh@shreyaagro.in', 'West Zone', 'Maharashtra', 'Pune', '2022-02-14'],
      ['EMP-006', 'Venkatramanan S.', 'Sales', 'Sales Manager', 'Regional Sales Manager - South', 1, '+91-9811100006', 'venkat.s@shreyaagro.in', 'South Zone', 'Karnataka', 'Bengaluru', '2022-03-20'],
      ['EMP-007', 'Ananya Banerjee', 'Marketing', 'Marketing Manager', 'Brand & Trade Marketing Lead', 1, '+91-9811100007', 'ananya.b@shreyaagro.in', 'Pan-India', 'West Bengal', 'Kolkata', '2022-05-05'],
      ['EMP-008', 'Priya Nair', 'Human Resources', 'HR', 'HR Executive - Field Payroll', 2, '+91-9811100008', 'priya.nair@shreyaagro.in', 'South & West', 'Maharashtra', 'Mumbai', '2023-01-10'],
      ['EMP-009', 'Karanvir Gill', 'Marketing', 'Marketing Executive', 'BTL & Activation Executive', 7, '+91-9811100009', 'karanvir.gill@shreyaagro.in', 'North & West', 'Haryana', 'Gurugram', '2023-04-18'],
      ['EMP-010', 'Ritika Joshi', 'Marketing', 'Marketing Executive', 'Trade Merchandising Executive', 7, '+91-9811100010', 'ritika.joshi@shreyaagro.in', 'West Zone', 'Maharashtra', 'Pune', '2023-07-01'],
    ];

    const empIds = [];
    for (const e of mgmtEmployees) {
      const mgrDbId = e[5] ? empIds[e[5] - 1] : null;
      const r = await client.query(
        `INSERT INTO employees (employee_code, full_name, department, category, designation, reporting_manager_id, mobile, email, assigned_territory, state, city, joining_date)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
        [e[0], e[1], e[2], e[3], e[4], mgrDbId, e[6], e[7], e[8], e[9], e[10], e[11]]
      );
      empIds.push(r.rows[0].id);
    }

    // 10 Sales Executives (EMP-011 .. EMP-020)
    const salesExecs = [
      ['EMP-011', 'Rohit Verma', 'Sales', 'Sales Executive', 'Territory Sales Executive', 4, '+91-9870011011', 'rohit.verma@shreyaagro.in', 'Delhi NCR', 'Delhi', 'New Delhi', '2023-08-01'],
      ['EMP-012', 'Amitabh Shukla', 'Sales', 'Sales Executive', 'Territory Sales Executive', 4, '+91-9870011012', 'amitabh.shukla@shreyaagro.in', 'Lucknow Central', 'Uttar Pradesh', 'Lucknow', '2023-09-12'],
      ['EMP-013', 'Harish Choudhary', 'Sales', 'Sales Executive', 'Territory Sales Executive', 4, '+91-9870011013', 'harish.c@shreyaagro.in', 'Jaipur Urban', 'Rajasthan', 'Jaipur', '2023-10-05'],
      ['EMP-014', 'Sagar Patil', 'Sales', 'Sales Executive', 'Senior Sales Executive', 5, '+91-9870011014', 'sagar.patil@shreyaagro.in', 'Pune Metro', 'Maharashtra', 'Pune', '2022-11-15'],
      ['EMP-015', 'Nikhil Bhosale', 'Sales', 'Sales Executive', 'Territory Sales Executive', 5, '+91-9870011015', 'nikhil.b@shreyaagro.in', 'Nagpur & Vidarbha', 'Maharashtra', 'Nagpur', '2024-01-08'],
      ['EMP-016', 'Dhruv Patel', 'Sales', 'Sales Executive', 'Territory Sales Executive', 5, '+91-9870011016', 'dhruv.patel@shreyaagro.in', 'Surat & South Gujarat', 'Gujarat', 'Surat', '2024-02-19'],
      ['EMP-017', 'Manoj Tiwari', 'Sales', 'Sales Executive', 'Territory Sales Executive', 5, '+91-9870011017', 'manoj.tiwari@shreyaagro.in', 'Indore & Malwa', 'Madhya Pradesh', 'Indore', '2024-03-11'],
      ['EMP-018', 'Rishabh Kumar', 'Sales', 'Sales Executive', 'Territory Sales Executive', 6, '+91-9870011018', 'rishabh.k@shreyaagro.in', 'Patna & Central Bihar', 'Bihar', 'Patna', '2024-04-02'],
      ['EMP-019', 'Sai Kiran Reddy', 'Sales', 'Sales Executive', 'Senior Sales Executive', 6, '+91-9870011019', 'saikiran.r@shreyaagro.in', 'Hyderabad Metro', 'Telangana', 'Hyderabad', '2023-05-14'],
      ['EMP-020', 'Karthikeyan M.', 'Sales', 'Sales Executive', 'Territory Sales Executive', 6, '+91-9870011020', 'karthikeyan.m@shreyaagro.in', 'Chennai & North TN', 'Tamil Nadu', 'Chennai', '2024-06-01'],
    ];

    for (const e of salesExecs) {
      const mgrDbId = empIds[e[5] - 1];
      const r = await client.query(
        `INSERT INTO employees (employee_code, full_name, department, category, designation, reporting_manager_id, mobile, email, assigned_territory, state, city, joining_date)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
        [e[0], e[1], e[2], e[3], e[4], mgrDbId, e[6], e[7], e[8], e[9], e[10], e[11]]
      );
      empIds.push(r.rows[0].id);
    }

    // 4. 8 DEMO USERS (1 per Role)
    const demoUsers = [
      ['admin', 'admin@shreyaagro.in', 'Siddharth Sharma (Super Admin)', 'SUPER_ADMIN', null, null, empIds[0]],
      ['inventory', 'inventory@shreyaagro.in', 'Raghavendra Kulkarni (Inventory Mgr)', 'INVENTORY_MANAGER', null, null, empIds[2]],
      ['cnf_manager', 'cnf@shreyaagro.in', 'Prashant Deshmukh (West C&F Mgr)', 'CNF_MANAGER', cnfIds[1], null, null],
      ['ss_manager', 'ss@shreyaagro.in', 'Milind Joshi (Pune SS Mgr)', 'SS_MANAGER', ssIds[2], null, null],
      ['distributor', 'distributor@shreyaagro.in', 'Deccan Grocers Pvt Ltd (Distributor)', 'DISTRIBUTOR', null, distributorIds[6], null],
      ['hr_manager', 'hr@shreyaagro.in', 'Meenakshi Iyer (HR Manager)', 'HR_MANAGER', null, null, empIds[1]],
      ['sales_manager', 'sales.mgr@shreyaagro.in', 'Arvind Chauhan (Sales Manager)', 'SALES_MANAGER', null, null, empIds[3]],
      ['sales_exec', 'sales.exec@shreyaagro.in', 'Rohit Verma (Sales Executive)', 'SALES_EXECUTIVE', null, null, empIds[10]],
    ];

    const userIds = [];
    for (const u of demoUsers) {
      const r = await client.query(
        `INSERT INTO users (username, email, password_hash, full_name, role, location_id, distributor_id, employee_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
        [u[0], u[1], passwordHash, u[2], u[3], u[4], u[5], u[6]]
      );
      userIds.push(r.rows[0].id);
    }

    // 5. 30 FMCG PRODUCTS
    const productSpecs = [
      ['SAF-AT-001', 'Shreya Gold Chakki Fresh Atta 5 kg', 'Staples & Flour', 'Shreya Gold', '5 kg', 'BAG', '6 Bags / Master Bale', 6, 198, 212, 245, 5, 180, 150],
      ['SAF-AT-002', 'Shreya Gold Chakki Fresh Atta 10 kg', 'Staples & Flour', 'Shreya Gold', '10 kg', 'BAG', '4 Bags / Master Bale', 4, 385, 410, 465, 5, 140, 150],
      ['SAF-AT-003', 'Annapurna Sharbati MP Atta 5 kg', 'Staples & Flour', 'Annapurna Harvest', '5 kg', 'BAG', '6 Bags / Master Bale', 6, 228, 245, 285, 5, 120, 150],
      ['SAF-RC-004', 'Shreya Gold Royal Basmati Rice 5 kg', 'Rice & Grains', 'Shreya Gold', '5 kg', 'BAG', '6 Bags / Master Bale', 6, 540, 585, 675, 5, 100, 365],
      ['SAF-RC-005', 'Annapurna Daily Dubar Basmati 1 kg', 'Rice & Grains', 'Annapurna Harvest', '1 kg', 'POUCH', '24 Pouches / Carton', 24, 96, 105, 125, 5, 220, 365],
      ['SAF-RC-006', 'Annapurna Kolam Steam Rice 10 kg', 'Rice & Grains', 'Annapurna Harvest', '10 kg', 'BAG', '4 Bags / Master Bale', 4, 620, 665, 750, 5, 90, 365],
      ['SAF-OL-007', 'Shreya Gold Kachi Ghani Mustard Oil 1 L', 'Edible Oils', 'Shreya Gold', '1 L', 'BOTTLE', '12 Bottles / Carton', 12, 152, 164, 185, 5, 240, 270],
      ['SAF-OL-008', 'Shreya Gold Kachi Ghani Mustard Oil 5 L', 'Edible Oils', 'Shreya Gold', '5 L', 'JAR', '4 Jars / Carton', 4, 745, 795, 890, 5, 100, 270],
      ['SAF-OL-009', 'Annapurna Cold-Pressed Groundnut Oil 1 L', 'Edible Oils', 'Annapurna Harvest', '1 L', 'POUCH', '12 Pouches / Carton', 12, 185, 198, 225, 5, 160, 240],
      ['SAF-OL-010', 'Annapurna Pure Cow Desi Ghee 500 ml', 'Dairy & Ghee', 'Annapurna Harvest', '500 ml', 'JAR', '24 Jars / Carton', 24, 315, 340, 385, 12, 110, 270],
      ['SAF-OL-011', 'Annapurna Pure Cow Desi Ghee 1 L', 'Dairy & Ghee', 'Annapurna Harvest', '1 L', 'TIN', '12 Tins / Carton', 12, 610, 655, 740, 12, 80, 270],
      ['SAF-PL-012', 'Annapurna Unpolished Toor Dal 1 kg', 'Pulses & Lentils', 'Annapurna Harvest', '1 kg', 'POUCH', '24 Pouches / Carton', 24, 148, 160, 182, 5, 200, 240],
      ['SAF-PL-013', 'Annapurna Yellow Moong Dal 1 kg', 'Pulses & Lentils', 'Annapurna Harvest', '1 kg', 'POUCH', '24 Pouches / Carton', 24, 134, 144, 165, 5, 180, 240],
      ['SAF-PL-014', 'Annapurna Desi Chana Dal 1 kg', 'Pulses & Lentils', 'Annapurna Harvest', '1 kg', 'POUCH', '24 Pouches / Carton', 24, 104, 112, 130, 5, 180, 240],
      ['SAF-FL-015', 'Shreya Gold Fine Besan 1 kg', 'Staples & Flour', 'Shreya Gold', '1 kg', 'POUCH', '20 Pouches / Carton', 20, 108, 118, 138, 5, 190, 180],
      ['SAF-FL-016', 'Shreya Gold Thick Indori Poha 1 kg', 'Breakfast & Grains', 'Shreya Gold', '1 kg', 'POUCH', '20 Pouches / Carton', 20, 64, 70, 82, 5, 240, 180],
      ['SAF-FL-017', 'Shreya Gold Roasted Sooji / Rava 500 g', 'Breakfast & Grains', 'Shreya Gold', '500 g', 'POUCH', '30 Pouches / Carton', 30, 34, 38, 45, 5, 220, 150],
      ['SAF-SP-018', 'Gramin Swad Haldi (Turmeric) Powder 200 g', 'Spices & Masalas', 'Gramin Swad', '200 g', 'BOX', '40 Boxes / Carton', 40, 54, 60, 72, 5, 250, 365],
      ['SAF-SP-019', 'Gramin Swad Kashmiri Mirch Powder 200 g', 'Spices & Masalas', 'Gramin Swad', '200 g', 'BOX', '40 Boxes / Carton', 40, 78, 86, 105, 5, 220, 365],
      ['SAF-SP-020', 'Gramin Swad Dhania (Coriander) Powder 200 g', 'Spices & Masalas', 'Gramin Swad', '200 g', 'BOX', '40 Boxes / Carton', 40, 48, 54, 65, 5, 220, 365],
      ['SAF-SP-021', 'Gramin Swad Royal Garam Masala 100 g', 'Spices & Masalas', 'Gramin Swad', '100 g', 'BOX', '50 Boxes / Carton', 50, 62, 68, 85, 5, 200, 365],
      ['SAF-SP-022', 'Gramin Swad Whole Jeera (Cumin) 200 g', 'Spices & Masalas', 'Gramin Swad', '200 g', 'POUCH', '30 Pouches / Carton', 30, 92, 102, 120, 5, 160, 365],
      ['SAF-SP-023', 'Gramin Swad Compounded Hing 50 g', 'Spices & Masalas', 'Gramin Swad', '50 g', 'BOTTLE', '48 Bottles / Carton', 48, 88, 96, 115, 5, 140, 540],
      ['SAF-SN-024', 'Gramin Swad Bikaneri Bhujia 400 g', 'Snacks & Namkeen', 'Gramin Swad', '400 g', 'POUCH', '24 Pouches / Carton', 24, 96, 106, 125, 12, 200, 120],
      ['SAF-SN-025', 'Gramin Swad Punjabi Masala Papad 200 g', 'Snacks & Namkeen', 'Gramin Swad', '200 g', 'PACK', '40 Packs / Carton', 40, 58, 64, 78, 12, 180, 180],
      ['SAF-SN-026', 'Gramin Swad Roasted Foxnut Makhana 100 g', 'Snacks & Namkeen', 'Gramin Swad', '100 g', 'POUCH', '24 Pouches / Carton', 24, 142, 156, 185, 12, 120, 180],
      ['SAF-BV-027', 'Shreya Gold Assam CTC Leaf Tea 500 g', 'Beverages & Sweeteners', 'Shreya Gold', '500 g', 'POUCH', '20 Pouches / Carton', 20, 168, 182, 215, 5, 170, 365],
      ['SAF-BV-028', 'Annapurna Multiflora Forest Honey 500 g', 'Beverages & Sweeteners', 'Annapurna Harvest', '500 g', 'JAR', '24 Jars / Carton', 24, 195, 215, 255, 5, 120, 540],
      ['SAF-BV-029', 'Annapurna Organic Jaggery Powder 500 g', 'Beverages & Sweeteners', 'Annapurna Harvest', '500 g', 'POUCH', '24 Pouches / Carton', 24, 52, 58, 70, 5, 180, 240],
      ['SAF-RT-030', 'Gramin Swad Soya Protein Chunks 200 g', 'Ready-to-Cook', 'Gramin Swad', '200 g', 'POUCH', '30 Pouches / Carton', 30, 42, 47, 58, 12, 200, 270],
    ];

    const productIds = [];
    for (const p of productSpecs) {
      const r = await client.query(
        `INSERT INTO products
          (sku, name, category, brand, pack_size, uom, carton_config, units_per_carton, distributor_price, wholesale_price, retail_price, gst_percent, minimum_stock, shelf_life_days)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id`,
        p
      );
      productIds.push(r.rows[0].id);
    }

    // 6. 10 SUPPLIERS
    const supplierSpecs = [
      ['SUP-RM-01', 'Malwa Wheat & Grain Mills', 'RAW_MATERIAL', '23AABCM2201A1Z1', 'Harish Patidar', '+91-9826055001', 'sales@malwamills.in', 'Dewas', 'Madhya Pradesh', 120000, 4.7, 96.5],
      ['SUP-RM-02', 'Haryana Mustard Seed Co-op', 'RAW_MATERIAL', '06AABCH2202A1Z2', 'Kuldeep Yadav', '+91-9812055002', 'trade@haryanaseeds.in', 'Hisar', 'Haryana', 85000, 4.5, 93.0],
      ['SUP-RM-03', 'Guntur Spice Farms Pvt Ltd', 'RAW_MATERIAL', '37AABCG2203A1Z3', 'Subba Rao', '+91-9849055003', 'supply@gunturspices.in', 'Guntur', 'Andhra Pradesh', 70000, 4.8, 97.2],
      ['SUP-RM-04', 'Latur Pulses & Agro Processing', 'RAW_MATERIAL', '27AABCL2204A1Z4', 'Amol Deshmukh', '+91-9822055004', 'orders@laturpulses.in', 'Latur', 'Maharashtra', 95000, 4.4, 91.5],
      ['SUP-JW-05', 'Bikaner Heritage Foods (Job Work)', 'JOB_WORK', '08AABCB2205B1Z5', 'Mohanlal Mohta', '+91-9414055005', 'jw@bikanerheritage.in', 'Bikaner', 'Rajasthan', 60000, 4.6, 95.0],
      ['SUP-JW-06', 'Unjha Spice Grinding Works', 'JOB_WORK', '24AABCU2206B1Z6', 'Chintan Patel', '+91-9825055006', 'ops@unjhaspices.in', 'Mehsana', 'Gujarat', 55000, 4.7, 94.8],
      ['SUP-JW-07', 'Indore Poha & Extrusion Co.', 'JOB_WORK', '23AABCI2207B1Z7', 'Vivek Jain', '+91-9826155007', 'plant@indorepoha.in', 'Indore', 'Madhya Pradesh', 75000, 4.3, 90.2],
      ['SUP-FG-08', 'Upper Assam Tea Estates Ltd', 'FINISHED_GOODS', '18AABCU2208C1Z8', 'Dipankar Baruah', '+91-9435055008', 'b2b@assamteaco.in', 'Dibrugarh', 'Assam', 45000, 4.8, 97.8],
      ['SUP-FG-09', 'Himalayan Nectar & Honey Pvt Ltd', 'FINISHED_GOODS', '05AABCH2209C1Z9', 'Prakash Bisht', '+91-9412055009', 'supply@himalayannectar.in', 'Dehradun', 'Uttarakhand', 35000, 4.6, 95.4],
      ['SUP-FG-10', 'Karnal Royal Basmati Exports', 'FINISHED_GOODS', '06AABCK2210C1Z0', 'Gurpreet Singh', '+91-9813055010', 'domestic@karnalbasmati.in', 'Karnal', 'Haryana', 100000, 4.7, 96.1],
    ];

    const supplierIds = [];
    for (const s of supplierSpecs) {
      const r = await client.query(
        `INSERT INTO suppliers (code, name, supplier_type, gstin, contact_person, mobile, email, city, state, monthly_capacity_units, rating, on_time_rate)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
        s
      );
      supplierIds.push(r.rows[0].id);
    }

    // 7. 55 INVENTORY BATCHES (covering all 30 SKUs, C&Fs, SSs, FEFO multi-batch, near-expiry, expired, quality hold, damaged, in-transit)
    const batchRecords = [];
    // Give every product healthy stock at C&Fs (2 batches for FEFO demonstration on core SKUs)
    for (let i = 0; i < 30; i++) {
      const cnfIdx = i % 5;
      const ssIdx = i % 10;
      const cost = Number(productSpecs[i][8]) * 0.78;
      // Primary C&F batch (newer expiry)
      batchRecords.push([
        `BCH-26${String(i + 1).padStart(2, '0')}A`, productIds[i], cnfIds[cnfIdx],
        daysFromToday(-25), daysFromToday(150 + (i % 6) * 20),
        i % 3 === 0 ? 'SELF_MANUFACTURING' : i % 3 === 1 ? 'JOB_WORK' : 'DIRECT_PURCHASE',
        `SRC-${100 + i}`, cost.toFixed(2), 420 + (i % 5) * 80, 0, 'AVAILABLE'
      ]);
      // Secondary SS batch (earlier expiry to demonstrate FEFO)
      if (i < 16) {
        const expOffset = i === 2 ? 14 : i === 7 ? 22 : i === 12 ? -6 : 65 + i * 5;
        const status = expOffset < 0 ? 'EXPIRED' : 'AVAILABLE';
        const qty = i === 4 ? 45 : 190 + (i % 4) * 35; // product 4 low stock at SS
        batchRecords.push([
          `BCH-26${String(i + 1).padStart(2, '0')}B`, productIds[i], ssIds[ssIdx],
          daysFromToday(-95), daysFromToday(expOffset),
          'TRANSFER', `TRN-INIT-${i + 1}`, cost.toFixed(2), qty, 0, status
        ]);
      }
    }
    // Add 9 extra FEFO / status demo batches at Pune SS (ssIds[2]) and West C&F (cnfIds[1]) so Demo Role views are rich
    batchRecords.push(
      ['BCH-FEFO-01A', productIds[0], ssIds[2], daysFromToday(-80), daysFromToday(18), 'TRANSFER', 'TRN-8801', '154.00', 140, 0, 'AVAILABLE'],
      ['BCH-FEFO-01B', productIds[0], ssIds[2], daysFromToday(-20), daysFromToday(125), 'TRANSFER', 'TRN-8840', '154.00', 260, 0, 'AVAILABLE'],
      ['BCH-FEFO-06A', productIds[6], ssIds[2], daysFromToday(-90), daysFromToday(24), 'TRANSFER', 'TRN-8802', '118.00', 120, 0, 'AVAILABLE'],
      ['BCH-FEFO-06B', productIds[6], ssIds[2], daysFromToday(-15), daysFromToday(210), 'TRANSFER', 'TRN-8841', '118.00', 300, 0, 'AVAILABLE'],
      ['BCH-FEFO-11A', productIds[11], ssIds[2], daysFromToday(-30), daysFromToday(180), 'TRANSFER', 'TRN-8842', '115.00', 240, 0, 'AVAILABLE'],
      ['BCH-QH-901', productIds[9], cnfIds[1], daysFromToday(-5), daysFromToday(260), 'SELF_MANUFACTURING', 'PRD-2026-04', '245.00', 60, 0, 'QUALITY_HOLD'],
      ['BCH-DMG-902', productIds[23], cnfIds[1], daysFromToday(-45), daysFromToday(75), 'JOB_WORK', 'JW-2026-02', '74.00', 18, 0, 'DAMAGED'],
      ['BCH-EXP-903', productIds[16], cnfIds[0], daysFromToday(-165), daysFromToday(-10), 'SELF_MANUFACTURING', 'PRD-2026-01', '26.00', 32, 0, 'EXPIRED'],
      ['BCH-TRN-904', productIds[3], ssIds[2], daysFromToday(-10), daysFromToday(340), 'TRANSFER', 'TRN-2026-012', '420.00', 80, 0, 'IN_TRANSIT']
    );

    const batchIds = [];
    for (const b of batchRecords) {
      const r = await client.query(
        `INSERT INTO inventory_batches
          (batch_number, product_id, location_id, mfg_date, expiry_date, source_type, source_reference, unit_cost, quantity, reserved_qty, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
        b
      );
      batchIds.push(r.rows[0].id);
    }

    // Seed Inventory Ledger entries for recent movements
    for (let i = 0; i < 20; i++) {
      const b = batchRecords[i];
      await client.query(
        `INSERT INTO inventory_ledger
          (product_id, batch_id, batch_number, location_id, movement_type, quantity_change, balance_after, reference_type, reference_code, remarks, performed_by, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [
          b[1], batchIds[i], b[0], b[2],
          i % 2 === 0 ? 'GRN' : 'TRANSFER_IN',
          b[8], b[8], 'SEED_OPENING', b[6],
          `Initial verified stock batch ${b[0]}`, 'Raghavendra Kulkarni',
          isoTsDaysOffset(-(20 - i), 10, 15),
        ]
      );
    }

    // Stock Transfers (including 1 IN_TRANSIT and 2 RECEIVED)
    const trn1 = await client.query(
      `INSERT INTO stock_transfers (transfer_number, from_location_id, to_location_id, status, dispatch_date, vehicle_no, driver_name, remarks, created_by)
       VALUES ('TRN-2026-012', $1, $2, 'IN_TRANSIT', $3, 'MH-04-GJ-7741', 'Suresh Yadav', 'Scheduled monthly replenishment to Pune SS', $4) RETURNING id`,
      [cnfIds[1], ssIds[2], isoTsDaysOffset(-1, 14, 0), userIds[2]]
    );
    await client.query(
      `INSERT INTO stock_transfer_items (transfer_id, product_id, batch_id, batch_number, quantity)
       VALUES ($1, $2, $3, 'BCH-TRN-904', 80)`,
      [trn1.rows[0].id, productIds[3], batchIds[batchIds.length - 1]]
    );

    const trn2 = await client.query(
      `INSERT INTO stock_transfers (transfer_number, from_location_id, to_location_id, status, dispatch_date, received_date, vehicle_no, driver_name, remarks, created_by)
       VALUES ('TRN-2026-011', $1, $2, 'RECEIVED', $3, $4, 'HR-55-AK-2910', 'Balwinder Singh', 'Delivered & QC verified at Awadh SS', $5) RETURNING id`,
      [cnfIds[0], ssIds[0], isoTsDaysOffset(-5, 9, 0), isoTsDaysOffset(-3, 16, 30), userIds[1]]
    );
    await client.query(
      `INSERT INTO stock_transfer_items (transfer_id, product_id, batch_id, batch_number, quantity, received_qty)
       VALUES ($1, $2, $3, $4, 150, 150)`,
      [trn2.rows[0].id, productIds[0], batchIds[0], batchRecords[0][0]]
    );

    // Replenishment Requests from SS
    await client.query(
      `INSERT INTO replenishment_requests (request_number, ss_location_id, cnf_location_id, product_id, requested_qty, status, notes, requested_by)
       VALUES
        ('REQ-SS-201', $1, $2, $3, 200, 'PENDING', 'Fast-moving Atta stock below safety buffer', 'Milind Joshi'),
        ('REQ-SS-202', $4, $5, $6, 150, 'APPROVED', 'Festival demand spike in Lucknow', 'Anurag Tiwari')`,
      [ssIds[2], cnfIds[1], productIds[4], ssIds[0], cnfIds[0], productIds[6]]
    );

    // 8. PROCUREMENT & SOURCING (PR, PO, GRN, BOM, Production Orders, Job Work Orders)
    await client.query(
      `INSERT INTO purchase_requests (pr_number, location_id, product_id, requested_qty, required_by, priority, status, requested_by, notes)
       VALUES
        ('PR-2026-001', $1, $2, 600, $3, 'URGENT', 'PENDING', 'Prashant Deshmukh', 'West Zone Basmati stock buffer'),
        ('PR-2026-002', $4, $5, 400, $6, 'NORMAL', 'CONVERTED_TO_PO', 'Vikramaditya Malhotra', 'Assam CTC Tea quarterly replenishment')`,
      [cnfIds[1], productIds[3], daysFromToday(5), cnfIds[0], productIds[26], daysFromToday(7)]
    );

    const po1 = await client.query(
      `INSERT INTO purchase_orders (po_number, supplier_id, destination_location_id, sourcing_method, order_date, expected_date, total_amount, status, remarks, created_by)
       VALUES
        ('PO-2026-101', $1, $2, 'DIRECT_PURCHASE', $3, $4, 198000, 'APPROVED', 'Assam CTC Tea batch replenishment', 'Raghavendra Kulkarni'),
        ('PO-2026-102', $5, $6, 'DIRECT_PURCHASE', $7, $8, 136500, 'PENDING_APPROVAL', 'Himalayan Honey Q4 procurement', 'Raghavendra Kulkarni')
       RETURNING id`,
      [supplierIds[7], cnfIds[0], daysFromToday(-4), daysFromToday(3), supplierIds[8], cnfIds[1], daysFromToday(-1), daysFromToday(6)]
    );
    await client.query(
      `INSERT INTO purchase_order_items (po_id, product_id, ordered_qty, received_qty, unit_price, line_total)
       VALUES ($1, $2, 1200, 0, 165, 198000), ($3, $4, 700, 0, 195, 136500)`,
      [po1.rows[0].id, productIds[26], po1.rows[1].id, productIds[27]]
    );

    const grn1 = await client.query(
      `INSERT INTO grns (grn_number, source_type, reference_number, supplier_id, location_id, qc_status, received_by, remarks)
       VALUES ('GRN-2026-501', 'DIRECT_PURCHASE', 'PO-2026-099', $1, $2, 'PASSED', 'Vikramaditya Malhotra', 'Moisture & packaging QC passed')
       RETURNING id`,
      [supplierIds[9], cnfIds[0]]
    );
    await client.query(
      `INSERT INTO grn_items (grn_id, product_id, batch_number, mfg_date, expiry_date, received_qty, accepted_qty, rejected_qty)
       VALUES ($1, $2, 'BCH-2604A', $3, $4, 500, 500, 0)`,
      [grn1.rows[0].id, productIds[3], daysFromToday(-12), daysFromToday(350)]
    );

    // BOM + Self-Manufacturing Production Orders
    const bom1 = await client.query(
      `INSERT INTO bom_headers (bom_code, product_id, raw_materials, standard_batch_qty, expected_wastage_pct)
       VALUES
        ('BOM-ATTA-5K', $1, '[{"material":"MP Sharbati Wheat Grain","qty_kg":2600},{"material":"BOPP Laminated 5kg Pouches","qty_units":505}]'::jsonb, 500, 1.8),
        ('BOM-OIL-1L', $2, '[{"material":"Black Mustard Seeds (Grade A)","qty_kg":1450},{"material":"1L Food-Grade PET Bottles","qty_units":510}]'::jsonb, 500, 2.2)
       RETURNING id`,
      [productIds[0], productIds[6]]
    );

    await client.query(
      `INSERT INTO production_orders (prod_order_number, bom_id, product_id, plant_location_id, planned_qty, produced_qty, wastage_qty, raw_material_consumed, status, batch_number, start_date, completion_date)
       VALUES
        ('PRD-2026-004', $1, $2, $3, 500, 492, 8, '{"wheat_kg":2600,"pouches":505}'::jsonb, 'COMPLETED', 'BCH-MFG-041', $4, $5),
        ('PRD-2026-005', $6, $7, $3, 600, 0, 0, '{"mustard_seed_kg":1740}'::jsonb, 'IN_PROGRESS', 'BCH-MFG-042', $5, NULL)`,
      [bom1.rows[0].id, productIds[0], plantId, daysFromToday(-3), daysFromToday(0), bom1.rows[1].id, productIds[6]]
    );

    // Third-Party Job Work Orders
    await client.query(
      `INSERT INTO job_work_orders (jw_number, supplier_id, product_id, destination_location_id, material_issued, material_qty_kg, ordered_units, received_units, job_charge_per_unit, status, batch_number, expected_date)
       VALUES
        ('JW-2026-001', $1, $2, $3, 'Gram Flour + Spices + Nitrogen Flush Pouches', 1200, 2500, 0, 9.20, 'IN_PRODUCTION', 'BCH-JW-011', $4),
        ('JW-2026-002', $5, $6, $7, 'Raw Whole Turmeric Rhizomes (Salem)', 900, 4000, 4000, 6.50, 'RECEIVED_TO_INVENTORY', 'BCH-JW-012', $8)`,
      [supplierIds[4], productIds[23], cnfIds[1], daysFromToday(2), supplierIds[5], productIds[17], cnfIds[4], daysFromToday(-4)]
    );

    // 9. 25 SALES ORDERS + DISPATCHES + INVOICES + PAYMENTS + RETURNS
    const soStatuses = [
      'DELIVERED', 'DELIVERED', 'DELIVERED', 'DELIVERED', 'DELIVERED',
      'DELIVERED', 'DELIVERED', 'DELIVERED', 'DISPATCHED', 'DISPATCHED',
      'DISPATCHED', 'DISPATCHED', 'PARTIALLY_DISPATCHED', 'PARTIALLY_DISPATCHED',
      'RESERVED', 'RESERVED', 'RESERVED', 'RESERVED', 'RESERVED',
      'PENDING_APPROVAL', 'PENDING_APPROVAL', 'PENDING_APPROVAL', 'PENDING_APPROVAL',
      'PENDING_APPROVAL', 'PENDING_APPROVAL'
    ];

    for (let i = 0; i < 25; i++) {
      const distIdx = i % 30;
      const dist = distributorSpecs[distIdx];
      const fulfillingLocId = ssIds[dist[8]];
      const execEmpId = empIds[10 + (i % 10)];
      const pIdx1 = i % 15;
      const pIdx2 = (i + 5) % 25;
      const qty1 = 25 + (i % 5) * 10;
      const qty2 = 15 + (i % 4) * 8;
      const price1 = Number(productSpecs[pIdx1][8]);
      const price2 = Number(productSpecs[pIdx2][8]);
      const sub = qty1 * price1 + qty2 * price2;
      const tax = Number((sub * 0.05).toFixed(2));
      const total = Number((sub + tax).toFixed(2));
      const status = soStatuses[i];
      const orderDate = daysFromToday(-(25 - i));
      const orderNum = `SO-2026-${String(101 + i)}`;

      const soRes = await client.query(
        `INSERT INTO sales_orders
          (order_number, distributor_id, fulfilling_location_id, sales_executive_id, order_date, subtotal, discount_amount, tax_amount, total_amount, credit_check_status, status, payment_status, notes)
         VALUES ($1,$2,$3,$4,$5,$6,0,$7,$8,'PASSED',$9,$10,$11) RETURNING id`,
        [
          orderNum, distributorIds[distIdx], fulfillingLocId, execEmpId,
          orderDate, sub.toFixed(2), tax.toFixed(2), total.toFixed(2),
          status,
          status === 'DELIVERED' && i % 2 === 0 ? 'PAID' : 'UNPAID',
          `Monthly secondary order for ${dist[1]}`
        ]
      );
      const soId = soRes.rows[0].id;
      const dispQty1 = ['DISPATCHED', 'DELIVERED'].includes(status) ? qty1 : status === 'PARTIALLY_DISPATCHED' ? Math.floor(qty1 / 2) : 0;
      const dispQty2 = ['DISPATCHED', 'DELIVERED'].includes(status) ? qty2 : 0;
      const resQty1 = ['RESERVED', 'PARTIALLY_DISPATCHED'].includes(status) ? qty1 - dispQty1 : 0;
      const resQty2 = ['RESERVED', 'PARTIALLY_DISPATCHED'].includes(status) ? qty2 - dispQty2 : 0;

      await client.query(
        `INSERT INTO sales_order_items (sales_order_id, product_id, ordered_qty, reserved_qty, dispatched_qty, unit_price, line_total)
         VALUES ($1,$2,$3,$4,$5,$6,$7), ($1,$8,$9,$10,$11,$12,$13)`,
        [
          soId, productIds[pIdx1], qty1, resQty1, dispQty1, price1, (qty1 * price1 * 1.05).toFixed(2),
          productIds[pIdx2], qty2, resQty2, dispQty2, price2, (qty2 * price2 * 1.05).toFixed(2),
        ]
      );

      if (['DELIVERED', 'DISPATCHED', 'PARTIALLY_DISPATCHED'].includes(status)) {
        const dspStatus = status === 'DELIVERED' ? 'DELIVERED' : i === 10 ? 'DELAYED' : 'IN_TRANSIT';
        const dspRes = await client.query(
          `INSERT INTO dispatches
            (dispatch_number, sales_order_id, from_location_id, distributor_id, transporter_name, vehicle_number, lr_number, dispatch_date, expected_delivery_date, delivered_at, pod_signed_by, status)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
          [
            `DSP-2026-${String(201 + i)}`, soId, fulfillingLocId, distributorIds[distIdx],
            'Shreya Express Fleet', `MH-12-TR-${1040 + i}`, `LR-99${100 + i}`,
            isoTsDaysOffset(-(24 - i), 11, 0),
            daysFromToday(-(22 - i)),
            status === 'DELIVERED' ? isoTsDaysOffset(-(22 - i), 17, 15) : null,
            status === 'DELIVERED' ? dist[3] : null,
            dspStatus,
          ]
        );

        const invStatus = status === 'DELIVERED' && i % 2 === 0 ? 'PAID' : 'OPEN';
        const paidAmt = invStatus === 'PAID' ? total : 0;
        const invRes = await client.query(
          `INSERT INTO invoices (invoice_number, sales_order_id, dispatch_id, distributor_id, invoice_date, due_date, total_amount, paid_amount, status)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
          [
            `INV-26-${String(301 + i)}`, soId, dspRes.rows[0].id, distributorIds[distIdx],
            orderDate, daysFromToday(30 - (24 - i)), total.toFixed(2), paidAmt.toFixed(2), invStatus
          ]
        );

        if (invStatus === 'PAID') {
          await client.query(
            `INSERT INTO payments (payment_number, invoice_id, distributor_id, amount, payment_mode, reference_utr, payment_date, recorded_by)
             VALUES ($1,$2,$3,$4,'NEFT',$5,$6,'Accounts Desk')`,
            [`PAY-26-${String(401 + i)}`, invRes.rows[0].id, distributorIds[distIdx], total.toFixed(2), `UTR2600${8810 + i}`, daysFromToday(-(18 - i))]
          );
        }
      }
    }

    await client.query(
      `INSERT INTO sales_returns (return_number, distributor_id, location_id, product_id, batch_number, quantity, reason, credit_note_number, credit_amount, status)
       VALUES
        ('RET-2026-01', $1, $2, $3, 'BCH-2607B', 8, 'Transit carton tear on 1L pouch', 'CN-2026-01', 1480.00, 'APPROVED'),
        ('RET-2026-02', $4, $5, $6, 'BCH-2603A', 5, 'Near-expiry exchange request', NULL, 1140.00, 'PENDING')`,
      [distributorIds[6], ssIds[2], productIds[8], distributorIds[0], ssIds[0], productIds[2]]
    );

    // 10. ATTENDANCE RECORDS FOR CURRENT DEMO MONTH (across all 20 employees)
    const today = new Date();
    const dayOfMonth = today.getDate();
    const daysToSeed = Math.min(dayOfMonth, 12);
    for (let dOffset = daysToSeed - 1; dOffset >= 0; dOffset--) {
      const attDate = daysFromToday(-dOffset);
      const isToday = dOffset === 0;
      for (let eIdx = 0; eIdx < empIds.length; eIdx++) {
        // Leave realistic variation: ~85% present, some late, 1 missed punch-out yesterday, 1 on leave
        if (isToday && eIdx === 19) continue; // not punched in yet
        if (!isToday && (eIdx + dOffset) % 13 === 0) {
          await client.query(
            `INSERT INTO attendance_records
              (employee_id, attendance_date, attendance_status, verification_status, notes)
             VALUES ($1,$2,'ON_LEAVE','LEAVE_APPROVED','Approved casual/medical leave')`,
            [empIds[eIdx], attDate]
          );
          continue;
        }
        const isLate = (eIdx + dOffset) % 6 === 0;
        const inHour = isLate ? 10 : 9;
        const inMin = isLate ? 20 + (eIdx % 25) : 5 + (eIdx % 20);
        const missedPunchOut = !isToday && dOffset === 1 && (eIdx === 13 || eIdx === 17);
        const punchInTs = isoTsDaysOffset(-dOffset, inHour, inMin);
        const punchOutTs = isToday || missedPunchOut ? null : isoTsDaysOffset(-dOffset, 18, 15 + (eIdx % 30));
        const hours = punchOutTs ? Number((8.5 - (isLate ? 0.8 : 0)).toFixed(2)) : 0;
        const status = missedPunchOut ? 'MISSED_PUNCH_OUT' : isLate ? 'LATE' : 'PRESENT';

        // Use city-appropriate coordinates for employee
        const cityCoords = [
          [19.0760, 72.8777], [19.0825, 72.8811], [19.2183, 72.9781],
          [28.6139, 77.2090], [18.5204, 73.8567], [12.9716, 77.5946],
          [22.5726, 88.3639], [19.0760, 72.8777], [28.4595, 77.0266], [18.5204, 73.8567],
          [28.6315, 77.2167], [26.8467, 80.9462], [26.9124, 75.7873], [18.5204, 73.8567],
          [21.1458, 79.0882], [21.1702, 72.8311], [22.7196, 75.8577], [25.5941, 85.1376],
          [17.3850, 78.4867], [13.0827, 80.2707],
        ];
        const [lat, lng] = cityCoords[eIdx];

        await client.query(
          `INSERT INTO attendance_records
            (employee_id, attendance_date, punch_in_at, punch_out_at, latitude, longitude, location_accuracy, punch_out_lat, punch_out_lng, verification_status, face_snapshot_captured, consent_given, attendance_status, late_arrival, working_hours)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'SIMULATED_FACE_VERIFIED',TRUE,TRUE,$10,$11,$12)`,
          [
            empIds[eIdx], attDate, punchInTs, punchOutTs,
            lat + (dOffset * 0.001), lng + (dOffset * 0.001), 18.5,
            punchOutTs ? lat + 0.004 : null, punchOutTs ? lng + 0.003 : null,
            status, isLate, hours,
          ]
        );
      }
    }

    await client.query(
      `INSERT INTO leave_requests (employee_id, leave_type, start_date, end_date, days_count, reason, status, approved_by)
       VALUES
        ($1, 'CASUAL', $2, $3, 2, 'Family function in hometown', 'PENDING', NULL),
        ($4, 'SICK', $5, $5, 1, 'Viral fever rest', 'APPROVED', 'Meenakshi Iyer')`,
      [empIds[14], daysFromToday(3), daysFromToday(4), empIds[12], daysFromToday(-2)]
    );

    // 11. 30 FIELD CUSTOMER VISITS (with real Indian city coordinates & sequences)
    const visitSpecs = [
      // Today's active & completed visits across Sales Executives (EMP-011 .. EMP-020)
      ['VIS-001', 10, 0, 1, 'Maharaja Super Mart', 'Connaught Place Block B, New Delhi', 'New Delhi', 'Delhi', 'Delhi NCR', 'Order Collection', 'Pitched Shreya Gold 5kg Atta + Mustard Oil combo scheme (3% extra slab)', 'Retailer agreed to 30 cartons trial', 'ORDER_GENERATED', 42500, 28.6328, 77.2197, 'COMPLETED', 10, 15, 10, 50],
      ['VIS-002', 10, 0, 2, 'Capital Provision Store', 'Karol Bagh Ajmal Khan Rd, New Delhi', 'New Delhi', 'Delhi', 'Delhi NCR', 'New SKU Pitch', 'Demonstrated Gramin Swad Makhana & Spices display rack', 'Requested 15 boxes Haldi & Mirch', 'ORDER_GENERATED', 26800, 28.6448, 77.1902, 'COMPLETED', 11, 30, 12, 10],
      ['VIS-003', 10, 0, 3, 'Aggarwal Kirana & Dry Fruits', 'Rohini Sector 7 Market, New Delhi', 'New Delhi', 'Delhi', 'Delhi NCR', 'Stock Audit & Follow-up', 'Reviewed shelf visibility and pending credit note', 'Follow-up scheduled on Friday', 'FOLLOW_UP_REQUIRED', 0, 28.7126, 77.1155, 'COMPLETED', 13, 15, 13, 55],
      ['VIS-004', 10, 0, 4, 'Shanti Wholesale Bazaar', 'Azadpur Mandi Gate 2, New Delhi', 'New Delhi', 'Delhi', 'Delhi NCR', 'Bulk Order Pitch', 'Discussing 100-bale Basmati & Atta wholesale rate', 'Currently at shop meeting owner', 'IN_PROGRESS', 0, 28.7077, 77.1782, 'ACTIVE', 15, 10, null, null],

      ['VIS-005', 11, 0, 1, 'Avadh Grocers & Departmental', 'Hazratganj Main Market, Lucknow', 'Lucknow', 'Uttar Pradesh', 'Lucknow Central', 'Order Collection', 'Pitched Annapurna Cow Ghee festive pack', 'Booked 20 cartons Ghee & Oil', 'ORDER_GENERATED', 58400, 26.8489, 80.9462, 'COMPLETED', 10, 20, 11, 0],
      ['VIS-006', 11, 0, 2, 'Gomti Modern Retail', 'Vibhuti Khand, Gomti Nagar, Lucknow', 'Lucknow', 'Uttar Pradesh', 'Lucknow Central', 'Merchandising', 'Placed Shreya Gold shelf strips and sampling stand', 'Good visibility achieved', 'DEMO_COMPLETED', 0, 26.8624, 81.0012, 'COMPLETED', 12, 0, 12, 40],
      ['VIS-007', 11, 0, 3, 'Alambagh Kirana Kendra', 'Alambagh Chauraha, Lucknow', 'Lucknow', 'Uttar Pradesh', 'Lucknow Central', 'Payment Follow-up', 'Collected cheque reference & pitched Poha/Besan', 'Promised NEFT tomorrow', 'FOLLOW_UP_REQUIRED', 0, 26.8124, 80.9034, 'COMPLETED', 14, 15, 14, 50],

      ['VIS-008', 12, 0, 1, 'Hawa Mahal Provision Hub', 'Johari Bazaar, Jaipur', 'Jaipur', 'Rajasthan', 'Jaipur Urban', 'Order Collection', 'Pitched Shreya Gold Chakki Atta 10kg & Besan', 'Confirmed order of 45 bags', 'ORDER_GENERATED', 36200, 26.9196, 75.8263, 'COMPLETED', 10, 10, 10, 50],
      ['VIS-009', 12, 0, 2, 'Vaishali Super Store', 'Amrapali Marg, Vaishali Nagar, Jaipur', 'Jaipur', 'Rajasthan', 'Jaipur Urban', 'New Retailer Onboarding', 'Shared distributor margin sheet & sample kit', 'KYC documents collected', 'ORDER_GENERATED', 19500, 26.9112, 75.7445, 'COMPLETED', 11, 45, 12, 35],
      ['VIS-010', 12, 0, 3, 'Mansarovar Fresh Mart', 'Madhyam Marg, Mansarovar, Jaipur', 'Jaipur', 'Rajasthan', 'Jaipur Urban', 'Replenishment Check', 'Audited spice stock levels', 'Order pending owner approval', 'IN_PROGRESS', 0, 26.8542, 75.7641, 'ACTIVE', 14, 20, null, null],

      ['VIS-011', 13, 0, 1, 'Chitale & Sons Mart', 'Deccan Gymkhana, Pune', 'Pune', 'Maharashtra', 'Pune Metro', 'Order Collection', 'Pitched Annapurna Unpolished Pulses range', 'Confirmed 35 cartons Toor & Moong Dal', 'ORDER_GENERATED', 64200, 18.5158, 73.8415, 'COMPLETED', 9, 55, 10, 45],
      ['VIS-012', 13, 0, 2, 'Kothrud Bazaar Retail', 'Paud Road, Kothrud, Pune', 'Pune', 'Maharashtra', 'Pune Metro', 'New SKU Pitch', 'Introduced Gramin Swad Roasted Makhana', 'Trial order of 10 cartons placed', 'ORDER_GENERATED', 28400, 18.5074, 73.8077, 'COMPLETED', 11, 30, 12, 15],
      ['VIS-013', 13, 0, 3, 'Viman Nagar Hyper Mart', 'Datta Mandir Chowk, Viman Nagar, Pune', 'Pune', 'Maharashtra', 'Pune Metro', 'Distributor Sync', 'Checked display end-cap and expiry rotation', 'FEFO shelf rotation verified', 'DEMO_COMPLETED', 0, 18.5679, 73.9143, 'COMPLETED', 13, 40, 14, 25],

      ['VIS-014', 14, 0, 1, 'Sitabuldi Grain Emporium', 'Variety Square, Sitabuldi, Nagpur', 'Nagpur', 'Maharashtra', 'Nagpur & Vidarbha', 'Order Collection', 'Pitched 5L Mustard Oil jars & Atta bales', 'Booked 25 cartons', 'ORDER_GENERATED', 38900, 21.1434, 79.0806, 'COMPLETED', 10, 30, 11, 15],
      ['VIS-015', 14, 0, 2, 'Dharampeth Super Shop', 'West High Court Rd, Dharampeth, Nagpur', 'Nagpur', 'Maharashtra', 'Nagpur & Vidarbha', 'Follow-up', 'Discussed pending credit settlement', 'Follow-up in 3 days', 'FOLLOW_UP_REQUIRED', 0, 21.1401, 79.0609, 'COMPLETED', 12, 10, 12, 50],

      ['VIS-016', 15, 0, 1, 'Adajan Family Mart', 'LP Savani Road, Adajan, Surat', 'Surat', 'Gujarat', 'Surat & South Gujarat', 'Order Collection', 'Pitched Groundnut Oil 1L & Besan 1kg', 'Confirmed 40 cartons order', 'ORDER_GENERATED', 52400, 21.1959, 72.7933, 'COMPLETED', 10, 15, 11, 0],
      ['VIS-017', 15, 0, 2, 'Vesu Gourmet Grocers', 'VIP Road, Vesu, Surat', 'Surat', 'Gujarat', 'Surat & South Gujarat', 'New SKU Pitch', 'Sampled Multiflora Honey & Desi Ghee', 'Booked 12 cartons Honey', 'ORDER_GENERATED', 31200, 21.1418, 72.7709, 'COMPLETED', 12, 20, 13, 5],

      ['VIS-018', 16, 0, 1, 'Rajwada Wholesale Grocers', 'Rajwada Chowk, Indore', 'Indore', 'Madhya Pradesh', 'Indore & Malwa', 'Order Collection', 'Pitched Thick Indori Poha & Sharbati Atta', 'Confirmed 50 cartons', 'ORDER_GENERATED', 47500, 22.7186, 75.8551, 'COMPLETED', 10, 5, 10, 50],
      ['VIS-019', 16, 0, 2, 'Vijay Nagar Mart', 'AB Road, Vijay Nagar, Indore', 'Indore', 'Madhya Pradesh', 'Indore & Malwa', 'Stock Check', 'Checked shelf availability of Masalas', 'Currently meeting store buyer', 'IN_PROGRESS', 0, 22.7533, 75.8937, 'ACTIVE', 14, 30, null, null],

      ['VIS-020', 17, 0, 1, 'Boring Road Super Bazar', 'Boring Canal Road, Patna', 'Patna', 'Bihar', 'Patna & Central Bihar', 'Order Collection', 'Pitched Mustard Oil 1L & Soya Chunks', 'Booked 30 cartons', 'ORDER_GENERATED', 34800, 25.6145, 85.1185, 'COMPLETED', 10, 40, 11, 25],
      ['VIS-021', 17, 0, 2, 'Kankarbagh Provision Mart', 'Main Road, Kankarbagh, Patna', 'Patna', 'Bihar', 'Patna & Central Bihar', 'Follow-up', 'Reviewed festive scheme discount', 'Requested callback Monday', 'FOLLOW_UP_REQUIRED', 0, 25.6002, 85.1583, 'COMPLETED', 12, 15, 12, 55],

      ['VIS-022', 18, 0, 1, 'Jubilee Hills Organic & Mart', 'Road No. 36, Jubilee Hills, Hyderabad', 'Hyderabad', 'Telangana', 'Hyderabad Metro', 'Order Collection', 'Pitched Royal Basmati 5kg & Cow Desi Ghee', 'Booked 30 cartons premium range', 'ORDER_GENERATED', 74600, 17.4318, 78.4071, 'COMPLETED', 10, 0, 10, 45],
      ['VIS-023', 18, 0, 2, 'Madhapur Daily Needs', 'Hitech City Main Rd, Madhapur, Hyderabad', 'Hyderabad', 'Telangana', 'Hyderabad Metro', 'New SKU Pitch', 'Pitched Soya Chunks & Jaggery Powder', 'Trial order confirmed', 'ORDER_GENERATED', 21400, 17.4483, 78.3915, 'COMPLETED', 11, 30, 12, 20],
      ['VIS-024', 18, 0, 3, 'Secunderabad Wholesale Plaza', 'MG Road, Secunderabad, Hyderabad', 'Hyderabad', 'Telangana', 'Hyderabad Metro', 'Distributor Sync', 'Joint visit with Deccan Super Stockist', 'Pending stock order discussion', 'IN_PROGRESS', 0, 17.4399, 78.4983, 'ACTIVE', 15, 0, null, null],

      // Historical visits (-1 and -2 days) to reach 30 visits with rich history
      ['VIS-025', 10, -1, 1, 'South Ex Gourmet Foods', 'South Extension Part-II, New Delhi', 'New Delhi', 'Delhi', 'Delhi NCR', 'Order Collection', 'Pitched Basmati & Honey combo', 'Booked 22 cartons', 'ORDER_GENERATED', 48900, 28.5678, 77.2215, 'COMPLETED', 10, 15, 11, 0],
      ['VIS-026', 13, -1, 1, 'Baner Fresh Hypermarket', 'Baner Road, Pune', 'Pune', 'Maharashtra', 'Pune Metro', 'Order Collection', 'Pitched Atta & Dal monthly replenishment', 'Confirmed 40 cartons', 'ORDER_GENERATED', 54000, 18.5590, 73.7868, 'COMPLETED', 11, 0, 11, 45],
      ['VIS-027', 18, -1, 1, 'Gachibowli Super Store', 'Financial District Rd, Hyderabad', 'Hyderabad', 'Telangana', 'Hyderabad Metro', 'Merchandising', 'Set up Masala end-cap', 'Increased shelf share', 'DEMO_COMPLETED', 0, 17.4401, 78.3489, 'COMPLETED', 14, 0, 14, 40],
      ['VIS-028', 19, -1, 1, 'T Nagar Wholesale Traders', 'Usman Road, T Nagar, Chennai', 'Chennai', 'Tamil Nadu', 'Chennai & North TN', 'Order Collection', 'Pitched Kolam Rice & Garam Masala', 'Confirmed 35 cartons', 'ORDER_GENERATED', 61200, 13.0418, 80.2341, 'COMPLETED', 10, 30, 11, 20],
      ['VIS-029', 19, -1, 2, 'Velachery Mart & Grocers', '100 Feet Bypass Rd, Velachery, Chennai', 'Chennai', 'Tamil Nadu', 'Chennai & North TN', 'New Retailer Onboarding', 'Demonstrated full Shreya Agro catalog', 'Follow-up for first PO', 'FOLLOW_UP_REQUIRED', 0, 12.9784, 80.2206, 'COMPLETED', 12, 30, 13, 15],
      ['VIS-030', 11, -2, 1, 'Indira Nagar Provision Store', 'Sector 14, Indira Nagar, Lucknow', 'Lucknow', 'Uttar Pradesh', 'Lucknow Central', 'Order Collection', 'Pitched Mustard Oil & Poha', 'Booked 28 cartons', 'ORDER_GENERATED', 33400, 26.8851, 80.9963, 'COMPLETED', 11, 10, 11, 55],
    ];

    for (const v of visitSpecs) {
      await client.query(
        `INSERT INTO field_visits
          (visit_code, employee_id, visit_date, visit_sequence, customer_name, shop_address, city, state, territory, purpose, sales_pitch, visit_notes, outcome, order_value, latitude, longitude, location_accuracy, started_at, ended_at, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,15.0,$17,$18,$19)`,
        [
          v[0], empIds[v[1]], daysFromToday(v[2]), v[3], v[4], v[5], v[6], v[7], v[8],
          v[9], v[10], v[11], v[12], v[13], v[14], v[15],
          isoTsDaysOffset(v[2], v[17], v[18]),
          v[19] !== null ? isoTsDaysOffset(v[2], v[19], v[20]) : null,
          v[16],
        ]
      );
    }

    // 12. NOTIFICATIONS & INITIAL AUDIT LOGS
    await client.query(
      `INSERT INTO notifications (category, severity, title, message, target_role, link_path)
       VALUES
        ('LOW_STOCK', 'WARNING', 'Low Stock: Annapurna Daily Dubar Basmati 1 kg', 'Pune/Surat SS stock at 45 units (Minimum threshold: 220).', 'INVENTORY_MANAGER', '/inventory'),
        ('NEAR_EXPIRY', 'WARNING', 'Near-Expiry FEFO Priority: Shreya Gold Chakki Atta 5 kg', 'Batch BCH-FEFO-01A (140 units) at Pune SS expires within 18 days. Prioritized for FEFO picking.', 'SS_MANAGER', '/inventory'),
        ('EXPIRED_STOCK', 'CRITICAL', 'Expired Batch Quarantined: Roasted Sooji 500 g', 'Batch BCH-EXP-903 (32 units) at North C&F has passed expiry date.', 'INVENTORY_MANAGER', '/inventory'),
        ('PENDING_PO', 'INFO', 'Pending PO Approval: PO-2026-102', 'Himalayan Honey 700 units (₹1,36,500) awaiting approval.', 'INVENTORY_MANAGER', '/procurement'),
        ('PENDING_SO', 'WARNING', '6 Sales Orders Pending Commercial Approval', 'Distributor orders awaiting credit & stock reservation check.', 'SALES_MANAGER', '/sales'),
        ('DISPATCH_DELAY', 'CRITICAL', 'Dispatch Delay Alert: DSP-2026-211', 'Transit checkpoint delayed beyond expected ETA.', 'CNF_MANAGER', '/sales'),
        ('MISSED_PUNCH_OUT', 'WARNING', 'Missed Punch-Out Yesterday (2 Employees)', 'Sagar Patil & Rishabh Kumar missed evening punch-out.', 'HR_MANAGER', '/hrms'),
        ('PENDING_VISIT', 'INFO', '4 Active Field Visits In Progress', 'Sales executives currently logged at retail checkpoints.', 'SALES_MANAGER', '/field-force')`
    );

    await client.query(
      `INSERT INTO audit_logs (user_id, user_name, user_role, action, module, entity_type, entity_id, updated_value)
       VALUES
        ($1, 'Siddharth Sharma (Super Admin)', 'SUPER_ADMIN', 'DEMO_SEED_INITIALIZED', 'SYSTEM', 'database', 'seed', '{"products":30,"cnf":5,"ss":10,"distributors":30,"employees":20,"visits":30}'::jsonb),
        ($2, 'Raghavendra Kulkarni (Inventory Mgr)', 'INVENTORY_MANAGER', 'FEFO_POLICY_ENABLED', 'INVENTORY', 'policy', 'FEFO', '{"rule":"First Expiry First Out","auto_quarantine_expired":true}'::jsonb)`,
      [userIds[0], userIds[1]]
    );
  });

  console.log('[DB] Shreya Agro Foods Ltd. demo dataset seeded successfully.');
}

// Allow direct execution via `node src/db/seed.js`
if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  runSeed({ reset: true })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
