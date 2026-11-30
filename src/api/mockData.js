import { generateId } from '../utils';

const now = Date.now();

// Helper to hash tokens (simple mock hash, not real crypto)
const mockHash = (str) => {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return 'hash_' + Math.abs(hash).toString(36);
};

export const initialMockData = {
  // === CLOUD DATABASE (echo_cloud_postgres.sql) ===
  cloud: {
    accounts: [
      { 
        id: 'cloud_user_1', 
        username: 'writer1', 
        email: 'writer1@example.com', 
        display_name: 'أحمد الكاتب',
        password_hash: 'hashed_password_1', // Mock only, never real
        status: 'active', // active | suspended | revoked
        created_at: now - 2592000000,
        updated_at: now - 86400000
      },
      { 
        id: 'cloud_user_2', 
        username: 'writer2', 
        email: 'writer2@example.com', 
        display_name: 'سارة الأديبة',
        password_hash: 'hashed_password_2',
        status: 'active',
        created_at: now - 5184000000,
        updated_at: now - 172800000
      }
    ],
    
    devices: [
      {
        id: 'device_1',
        cloud_user_id: 'cloud_user_1',
        device_name: 'جهاز أحمد الرئيسي',
        device_type: 'desktop',
        last_seen_at: now - 3600000,
        created_at: now - 2592000000,
        is_revoked: false
      },
      {
        id: 'device_2',
        cloud_user_id: 'cloud_user_2',
        device_name: 'لابتوب سارة',
        device_type: 'laptop',
        last_seen_at: now - 7200000,
        created_at: now - 5184000000,
        is_revoked: false
      }
    ],
    
    offline_leases: [
      {
        id: 'lease_1',
        cloud_user_id: 'cloud_user_1',
        device_id: 'device_1',
        token: 'token_abc123xyz',
        token_hash: mockHash('token_abc123xyz'),
        issued_at: now - 3600000,
        expires_at: now + 86400000, // 24 hours from now
        is_revoked: false
      },
      {
        id: 'lease_2',
        cloud_user_id: 'cloud_user_2',
        device_id: 'device_2',
        token: 'token_def456uvw',
        token_hash: mockHash('token_def456uvw'),
        issued_at: now - 7200000,
        expires_at: now + 86400000,
        is_revoked: false
      }
    ],
    
    backups: []
  },

  // === LOCAL DATABASE (echo_local_schema.sql) ===
  local: {
    app_users: [
      {
        id: 'local_user_1',
        cloud_user_id: 'cloud_user_1',
        username: 'writer1',
        display_name: 'أحمد الكاتب',
        lease_token_hash: mockHash('token_abc123xyz'),
        lease_expires_at: now + 86400000,
        last_login_at: now - 3600000
      },
      {
        id: 'local_user_2',
        cloud_user_id: 'cloud_user_2',
        username: 'writer2',
        display_name: 'سارة الأديبة',
        lease_token_hash: mockHash('token_def456uvw'),
        lease_expires_at: now + 86400000,
        last_login_at: now - 172800000
      }
    ],
    
    projects: {
      'cloud_user_1': [
        { id: 'proj1', name: 'ظلال المدينة', lastEdited: now - 3600000 },
        { id: 'proj2', name: 'رحلة الغروب', lastEdited: now - 259200000 }
      ],
      'cloud_user_2': []
    },

    nodes: {
      'proj1': [
        { id: 'n1', parentId: null, name: 'المخطوطة', type: 'folder', isExpanded: true },
        { id: 'n2', parentId: 'n1', name: 'الجزء الأول', type: 'folder', isExpanded: true },
        { id: 'n3', parentId: 'n2', name: 'الفصل الأول', type: 'txt', content: 'كانت الشمس تميل نحو المغيب، تلقي بظلالها الطويلة على أزقة المدينة العتيقة.\n\nقال الرجل بصوت منخفض: "هل أنت متأكد من هذا الطريق؟"\nأجابته وهي تتقدم: "الثقة هي ما يبقينا على قيد الحياة في هذه الأزقة."\n\nيمشي كل منهما على حذر، وكل خطوة ترفع غبار الذكريات.' },
        { id: 'n4', parentId: 'n2', name: 'الفصل الثاني', type: 'txt', content: '' },
        { id: 'n5', parentId: 'n2', name: 'الفصل الثالث', type: 'txt', content: '' },
        { id: 'n6', parentId: 'n1', name: 'الشخصيات', type: 'folder', isExpanded: false },
        { id: 'n7', parentId: 'n1', name: 'المراجع', type: 'folder', isExpanded: false },
        { id: 'n8', parentId: 'n7', name: 'بحث تاريخي', type: 'pdf', size: '2.4 MB' },
        { id: 'n9', parentId: 'n7', name: 'خريطة المدينة', type: 'png', size: '1.1 MB' },
        { id: 'n10', parentId: null, name: 'ملاحظات', type: 'md', content: '# ملاحظات سريعة\n- مراجعة الفصل الأول\n- إضافة وصف للشخصية الرئيسية' },
        { id: 'n11', parentId: null, name: 'مشاهد الفجر', type: 'txt', content: 'استيقظت المدينة ببطء.\n\nقال الصبي لأمه: "لماذا السماء حمراء اليوم؟"\nابتسمت وقالت: "لأن الشمس تستأذن الفجر قبل أن تشرق."\n\nوالفجرُ يقبلُ من عينيكِ\nوالصبحُ يسكرُ من خديكِ\nوالكونُ يضيقُ إذا خلونا\nوالكونُ يتسعُ إذا أتيناه' }
      ]
    },

    openTabs: {
      'proj1': [
        { id: 'tab1', nodeId: 'n3', isActive: true },
        { id: 'tab2', nodeId: 'n11', isActive: false }
      ]
    },

    snapshots: {
      'n3': [
        { id: 'snap1', name: 'لقطة ١', isAuto: false, createdAt: now - 86400000, content: 'كانت الشمس تميل...' },
        { id: 'snap2', name: 'قبل الإضافة', isAuto: true, createdAt: now - 3600000, content: 'كانت الشمس...' }
      ]
    },

    library: {
      'cloud_user_1': [
        { id: 'lib1', title: 'زقاق المدق', author: 'نجيب محفوظ', era: 'حديث', isCopyrighted: false, addedAt: now - 604800000 },
        { id: 'lib2', title: 'موسم الهجرة إلى الشمال', author: 'الطيب صالح', era: 'حديث', isCopyrighted: false, addedAt: now - 518400000 },
        { id: 'lib3', title: 'ساق البامبو', author: 'سعود السنعوسي', era: 'معاصر', isCopyrighted: true, addedAt: now - 432000000 }
      ]
    },

    settings: {
      'cloud_user_1': { classifierMode: 'local' },
      'cloud_user_2': { classifierMode: 'local' }
    }
  },

  // Session state (not persisted to localStorage)
  currentSession: {
    cloudUserId: null,
    deviceId: null,
    leaseToken: null,
    leaseExpiresAt: null,
    isOnline: true
  }
};

export { mockHash };