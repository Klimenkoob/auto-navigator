import React, { useState } from 'react';
import { chatSubmit } from '../services/api';

/**
 * Demo bank application — simulates multi-step product flow with INTRA-PRODUCT BRANCHING.
 *
 * Flow:
 *   products → personal → identification [BRANCH: passport|phone|license|gosuslugi]
 *     → [BRANCH by product]:
 *       credit:   → credit_params → [BRANCH by type: education|auto|general] → done
 *       mortgage: → mortgage_type → [BRANCH: primary|secondary|parking] → mortgage_insurance → done
 *       deposit:  → deposit_params → done
 *       card:     → card_params → done
 *
 * Three levels of branching:
 *   1. Product selection (credit / mortgage / deposit / card)
 *   2. Intra-product (credit type, mortgage property type)
 *   3. Common identification type (passport / phone / license / gosuslugi)
 */
export const DemoBank: React.FC = () => {
  type Page =
    | 'products' | 'personal'
    // Common identification branching
    | 'id_passport' | 'id_phone' | 'id_license' | 'id_gosuslugi'
    // Credit: type selection → sub-branches
    | 'credit_params' | 'credit_education' | 'credit_auto' | 'credit_general'
    // Mortgage: type selection → sub-branches → insurance
    | 'mortgage_type' | 'mortgage_primary' | 'mortgage_secondary' | 'mortgage_parking' | 'mortgage_insurance'
    // Deposit & Card (no sub-branches)
    | 'deposit_params' | 'card_params'
    | 'done';

  const [page, setPage] = useState<Page>('products');
  const [product, setProduct] = useState('');
  const [idType, setIdType] = useState('');
  const [form, setForm] = useState({
    // Common: personal
    lastName: '', firstName: '', middleName: '',
    birthDate: '', phone: '', email: '', income: '',
    // Identification: passport
    passportSeries: '', passportNumber: '', issueDate: '', issuedBy: '', regAddress: '',
    // Identification: phone
    smsCode: '',
    // Identification: driver's license
    licenseNumber: '', licenseIssueDate: '', licenseCategory: '',
    // Identification: gosuslugi
    gosuslugiLogin: '', gosuslugiPassword: '', gosuslugiConfirmCode: '',
    // Credit common
    loanAmount: '', loanTerm: '', creditType: '',
    // Credit: education
    universityName: '', faculty: '', courseYear: '',
    // Credit: auto
    carMake: '', carModel: '', vinNumber: '',
    // Credit: general
    loanPurpose: '',
    // Mortgage common
    propertyType: '', downPayment: '', mortgageTerm: '',
    // Mortgage: primary
    developerName: '', buildingName: '', completionDate: '',
    // Mortgage: secondary
    propertyAddress: '',
    // Mortgage: parking
    nonResidentialType: '', parkingFloor: '', parkingArea: '',
    // Mortgage: insurance
    insuranceCompany: '', insuranceType: '',
    // Deposit
    depositAmount: '', depositTerm: '', interestPayout: '', autoRenewal: false,
    // Card
    cardLimit: '', cardType: '', deliveryAddress: '',
    // Common
    agree: false,
  });

  const update = (field: string, value: string | boolean) => {
    setForm(prev => ({ ...prev, [field]: value }));
  };

  /** Send fake submit on step transitions (Продолжить / Завершить / Далее) */
  const fakeSubmit = (step: string) => {
    const stringValues: Record<string, string> = {};
    Object.entries(form).forEach(([k, v]) => {
      if (v !== '' && v !== false) stringValues[k] = String(v);
    });
    chatSubmit(step, stringValues).catch(err =>
      console.warn('[DemoBank] Fake submit failed:', err)
    );
  };

  /** After identification, branch by product */
  const goToProductPage = () => {
    const mapping: Record<string, Page> = {
      credit: 'credit_params',
      mortgage: 'mortgage_type',
      deposit: 'deposit_params',
      card: 'card_params',
    };
    setPage(mapping[product] || 'credit_params');
  };

  /** After personal data, branch by identification type */
  const goToIdentification = () => {
    const mapping: Record<string, Page> = {
      passport: 'id_passport',
      phone: 'id_phone',
      license: 'id_license',
      gosuslugi: 'id_gosuslugi',
    };
    setPage(mapping[idType] || 'id_passport');
  };

  /** Credit sub-branch by credit type */
  const goToCreditSubPage = () => {
    const mapping: Record<string, Page> = {
      education: 'credit_education',
      auto: 'credit_auto',
      general: 'credit_general',
    };
    setPage(mapping[form.creditType] || 'credit_general');
  };

  /** Mortgage sub-branch by property type */
  const goToMortgageSubPage = () => {
    const mapping: Record<string, Page> = {
      primary: 'mortgage_primary',
      secondary: 'mortgage_secondary',
      parking: 'mortgage_parking',
    };
    setPage(mapping[form.propertyType] || 'mortgage_primary');
  };

  const productLabel = product === 'credit' ? 'кредит' : product === 'mortgage' ? 'ипотеку' : product === 'deposit' ? 'вклад' : 'карту';

  return (
    <div style={styles.app}>
      <header style={styles.header}>
        <span style={styles.logo}>DemoBank</span>
        <nav style={styles.nav}>
          <button style={styles.navBtn} onClick={() => setPage('products')}>Продукты</button>
          <button style={styles.navBtn} onClick={() => setPage('personal')}>Заявки</button>
        </nav>
      </header>

      <main style={styles.main}>

        {/* ── Products ── */}
        {page === 'products' && (
          <section>
            <h2>Выберите продукт</h2>
            <div style={styles.cards}>
              {[
                { id: 'credit', name: 'Кредит наличными', desc: 'До 5 000 000 руб. на любые цели' },
                { id: 'mortgage', name: 'Ипотека', desc: 'От 4.5% годовых' },
                { id: 'deposit', name: 'Вклад', desc: 'До 18% годовых' },
                { id: 'card', name: 'Кредитная карта', desc: 'До 120 дней без процентов' },
              ].map(p => (
                <div key={p.id}
                  style={{ ...styles.card, ...(product === p.id ? styles.cardSelected : {}) }}
                  onClick={() => setProduct(p.id)}
                >
                  <strong>{p.name}</strong>
                  <p style={styles.cardDesc}>{p.desc}</p>
                </div>
              ))}
            </div>
            {product && (
              <button style={styles.primaryBtn} onClick={() => { fakeSubmit('product_selection'); setPage('personal'); }}>
                Оформить {productLabel}
              </button>
            )}
          </section>
        )}

        {/* ── Personal Data (COMMON) ── */}
        {page === 'personal' && (
          <section>
            <h2>Персональные данные</h2>
            <div style={styles.form}>
              <fieldset style={styles.fieldset}>
                <legend>ФИО</legend>
                <label style={styles.label}>Фамилия *
                  <input style={styles.input} type="text" name="lastName" placeholder="Иванов"
                    value={form.lastName} onChange={e => update('lastName', e.target.value)} />
                </label>
                <label style={styles.label}>Имя *
                  <input style={styles.input} type="text" name="firstName" placeholder="Иван"
                    value={form.firstName} onChange={e => update('firstName', e.target.value)} />
                </label>
                <label style={styles.label}>Отчество
                  <input style={styles.input} type="text" name="middleName" placeholder="Иванович"
                    value={form.middleName} onChange={e => update('middleName', e.target.value)} />
                </label>
              </fieldset>
              <fieldset style={styles.fieldset}>
                <legend>Контакты</legend>
                <label style={styles.label}>Дата рождения *
                  <input style={styles.input} type="date" name="birthDate"
                    value={form.birthDate} onChange={e => update('birthDate', e.target.value)} />
                </label>
                <label style={styles.label}>Телефон *
                  <input style={styles.input} type="tel" name="phone" placeholder="+7 (900) 123-45-67"
                    value={form.phone} onChange={e => update('phone', e.target.value)} />
                </label>
                <label style={styles.label}>Email
                  <input style={styles.input} type="email" name="email" placeholder="ivan@example.com"
                    value={form.email} onChange={e => update('email', e.target.value)} />
                </label>
              </fieldset>
              <fieldset style={styles.fieldset}>
                <legend>Финансы</legend>
                <label style={styles.label}>Ежемесячный доход *
                  <input style={styles.input} type="number" name="income" placeholder="100000"
                    value={form.income} onChange={e => update('income', e.target.value)} />
                </label>
              </fieldset>

              {/* ── Identification type selection (COMMON BRANCH) ── */}
              <fieldset style={styles.fieldset}>
                <legend>Способ идентификации</legend>
                <div style={styles.idCards}>
                  {[
                    { id: 'passport', name: 'Паспорт РФ', icon: '🪪' },
                    { id: 'phone', name: 'По телефону', icon: '📱' },
                    { id: 'license', name: 'Водительские права', icon: '🚗' },
                    { id: 'gosuslugi', name: 'Госуслуги', icon: '🏛' },
                  ].map(t => (
                    <div key={t.id}
                      style={{ ...styles.idCard, ...(idType === t.id ? styles.cardSelected : {}) }}
                      onClick={() => setIdType(t.id)}
                    >
                      <span style={{ fontSize: 24 }}>{t.icon}</span>
                      <span style={{ fontSize: 13 }}>{t.name}</span>
                    </div>
                  ))}
                </div>
              </fieldset>

              <div style={styles.actions}>
                <button style={styles.secondaryBtn} onClick={() => setPage('products')}>Назад</button>
                <button style={{ ...styles.primaryBtn, ...(!idType ? styles.disabledBtn : {}) }}
                  disabled={!idType} onClick={() => { fakeSubmit('personal_data'); goToIdentification(); }}>
                  Продолжить
                </button>
              </div>
            </div>
          </section>
        )}

        {/* ══════════════════════════════════════════════ */}
        {/* ══  IDENTIFICATION BRANCHES (COMMON)        ══ */}
        {/* ══════════════════════════════════════════════ */}

        {/* ── ID: Passport ── */}
        {page === 'id_passport' && (
          <section>
            <h2>Идентификация: Паспорт РФ</h2>
            <div style={styles.form}>
              <fieldset style={styles.fieldset}>
                <legend>Паспорт РФ</legend>
                <label style={styles.label}>Серия *
                  <input style={styles.input} type="text" name="passportSeries" placeholder="4510"
                    value={form.passportSeries} onChange={e => update('passportSeries', e.target.value)} />
                </label>
                <label style={styles.label}>Номер *
                  <input style={styles.input} type="text" name="passportNumber" placeholder="123456"
                    value={form.passportNumber} onChange={e => update('passportNumber', e.target.value)} />
                </label>
                <label style={styles.label}>Дата выдачи *
                  <input style={styles.input} type="date" name="issueDate"
                    value={form.issueDate} onChange={e => update('issueDate', e.target.value)} />
                </label>
                <label style={styles.label}>Кем выдан *
                  <input style={styles.input} type="text" name="issuedBy" placeholder="ОВД района..."
                    value={form.issuedBy} onChange={e => update('issuedBy', e.target.value)} />
                </label>
              </fieldset>
              <fieldset style={styles.fieldset}>
                <legend>Адрес регистрации</legend>
                <label style={styles.label}>Полный адрес *
                  <textarea style={{ ...styles.input, minHeight: 60 }} name="regAddress"
                    placeholder="г. Москва, ул. Примерная, д. 1, кв. 1"
                    value={form.regAddress} onChange={e => update('regAddress', e.target.value)} />
                </label>
              </fieldset>
              <div style={styles.actions}>
                <button style={styles.secondaryBtn} onClick={() => setPage('personal')}>Назад</button>
                <button style={styles.primaryBtn} onClick={() => { fakeSubmit('id_passport'); goToProductPage(); }}>Продолжить</button>
              </div>
            </div>
          </section>
        )}

        {/* ── ID: Phone verification ── */}
        {page === 'id_phone' && (
          <section>
            <h2>Идентификация: По телефону</h2>
            <div style={styles.form}>
              <fieldset style={styles.fieldset}>
                <legend>Подтверждение номера</legend>
                <p style={{ fontSize: 14, color: '#666', margin: 0 }}>
                  На номер {form.phone || '+7 (XXX) XXX-XX-XX'} отправлен SMS-код
                </p>
                <label style={styles.label}>Код из SMS *
                  <input style={styles.input} type="text" name="smsCode" placeholder="1234"
                    value={form.smsCode} onChange={e => update('smsCode', e.target.value)} />
                </label>
              </fieldset>
              <div style={styles.actions}>
                <button style={styles.secondaryBtn} onClick={() => setPage('personal')}>Назад</button>
                <button style={styles.primaryBtn} onClick={() => { fakeSubmit('id_phone'); goToProductPage(); }}>Продолжить</button>
              </div>
            </div>
          </section>
        )}

        {/* ── ID: Driver's license ── */}
        {page === 'id_license' && (
          <section>
            <h2>Идентификация: Водительские права</h2>
            <div style={styles.form}>
              <fieldset style={styles.fieldset}>
                <legend>Водительское удостоверение</legend>
                <label style={styles.label}>Номер удостоверения *
                  <input style={styles.input} type="text" name="licenseNumber" placeholder="77 01 123456"
                    value={form.licenseNumber} onChange={e => update('licenseNumber', e.target.value)} />
                </label>
                <label style={styles.label}>Дата выдачи *
                  <input style={styles.input} type="date" name="licenseIssueDate"
                    value={form.licenseIssueDate} onChange={e => update('licenseIssueDate', e.target.value)} />
                </label>
                <label style={styles.label}>Категория *
                  <select style={styles.input} name="licenseCategory"
                    value={form.licenseCategory} onChange={e => update('licenseCategory', e.target.value)}>
                    <option value="">Выберите категорию</option>
                    <option value="A">A — мотоциклы</option>
                    <option value="B">B — легковые</option>
                    <option value="C">C — грузовые</option>
                    <option value="D">D — автобусы</option>
                  </select>
                </label>
              </fieldset>
              <div style={styles.actions}>
                <button style={styles.secondaryBtn} onClick={() => setPage('personal')}>Назад</button>
                <button style={styles.primaryBtn} onClick={() => { fakeSubmit('id_license'); goToProductPage(); }}>Продолжить</button>
              </div>
            </div>
          </section>
        )}

        {/* ── ID: Gosuslugi ── */}
        {page === 'id_gosuslugi' && (
          <section>
            <h2>Идентификация: Госуслуги</h2>
            <div style={styles.form}>
              <fieldset style={styles.fieldset}>
                <legend>Вход через Госуслуги</legend>
                <label style={styles.label}>Логин (СНИЛС / Телефон / Email) *
                  <input style={styles.input} type="text" name="gosuslugiLogin" placeholder="123-456-789 00"
                    value={form.gosuslugiLogin} onChange={e => update('gosuslugiLogin', e.target.value)} />
                </label>
                <label style={styles.label}>Пароль *
                  <input style={styles.input} type="password" name="gosuslugiPassword" placeholder="Пароль"
                    value={form.gosuslugiPassword} onChange={e => update('gosuslugiPassword', e.target.value)} />
                </label>
                <label style={styles.label}>Код подтверждения *
                  <input style={styles.input} type="text" name="gosuslugiConfirmCode" placeholder="123456"
                    value={form.gosuslugiConfirmCode} onChange={e => update('gosuslugiConfirmCode', e.target.value)} />
                </label>
              </fieldset>
              <div style={styles.actions}>
                <button style={styles.secondaryBtn} onClick={() => setPage('personal')}>Назад</button>
                <button style={styles.primaryBtn} onClick={() => { fakeSubmit('id_gosuslugi'); goToProductPage(); }}>Продолжить</button>
              </div>
            </div>
          </section>
        )}

        {/* ══════════════════════════════════════════════ */}
        {/* ══  BRANCH: Credit — type selection         ══ */}
        {/* ══════════════════════════════════════════════ */}
        {page === 'credit_params' && (
          <section>
            <h2>Параметры кредита</h2>
            <div style={styles.form}>
              <fieldset style={styles.fieldset}>
                <legend>Условия кредитования</legend>
                <label style={styles.label}>Сумма кредита *
                  <input style={styles.input} type="number" name="loanAmount" placeholder="500000"
                    value={form.loanAmount} onChange={e => update('loanAmount', e.target.value)} />
                </label>
                <label style={styles.label}>Срок кредита *
                  <select style={styles.input} name="loanTerm"
                    value={form.loanTerm} onChange={e => update('loanTerm', e.target.value)}>
                    <option value="">Выберите срок</option>
                    <option value="12">12 месяцев</option>
                    <option value="24">24 месяца</option>
                    <option value="36">36 месяцев</option>
                    <option value="60">60 месяцев</option>
                  </select>
                </label>
                <label style={styles.label}>Тип кредита *
                  <select style={styles.input} name="creditType"
                    value={form.creditType} onChange={e => update('creditType', e.target.value)}>
                    <option value="">Выберите тип</option>
                    <option value="education">Образование</option>
                    <option value="auto">Автокредит</option>
                    <option value="general">Общего назначения</option>
                  </select>
                </label>
              </fieldset>
              <div style={styles.actions}>
                <button style={styles.secondaryBtn} onClick={() => {
                  const backPage: Record<string, Page> = { passport: 'id_passport', phone: 'id_phone', license: 'id_license', gosuslugi: 'id_gosuslugi' };
                  setPage(backPage[idType] || 'id_passport');
                }}>Назад</button>
                <button style={{ ...styles.primaryBtn, ...(!form.creditType ? styles.disabledBtn : {}) }}
                  disabled={!form.creditType} onClick={() => { fakeSubmit('credit_params'); goToCreditSubPage(); }}>
                  Далее
                </button>
              </div>
            </div>
          </section>
        )}

        {/* ── Credit sub-branch: Education ── */}
        {page === 'credit_education' && (
          <section>
            <h2>Кредит на образование</h2>
            <div style={styles.form}>
              <fieldset style={styles.fieldset}>
                <legend>Данные учебного заведения</legend>
                <label style={styles.label}>Название университета *
                  <input style={styles.input} type="text" name="universityName" placeholder="МГУ им. Ломоносова"
                    value={form.universityName} onChange={e => update('universityName', e.target.value)} />
                </label>
                <label style={styles.label}>Факультет *
                  <input style={styles.input} type="text" name="faculty" placeholder="Экономический"
                    value={form.faculty} onChange={e => update('faculty', e.target.value)} />
                </label>
                <label style={styles.label}>Курс *
                  <select style={styles.input} name="courseYear"
                    value={form.courseYear} onChange={e => update('courseYear', e.target.value)}>
                    <option value="">Выберите курс</option>
                    <option value="1">1 курс</option>
                    <option value="2">2 курс</option>
                    <option value="3">3 курс</option>
                    <option value="4">4 курс</option>
                    <option value="5">5 курс (магистратура)</option>
                    <option value="6">6 курс (аспирантура)</option>
                  </select>
                </label>
              </fieldset>
              <label style={styles.checkboxLabel}>
                <input type="checkbox" name="agree"
                  checked={form.agree} onChange={e => update('agree', e.target.checked)} />
                Согласие на обработку персональных данных
              </label>
              <div style={styles.actions}>
                <button style={styles.secondaryBtn} onClick={() => setPage('credit_params')}>Назад</button>
                <button style={{ ...styles.primaryBtn, ...(form.agree ? {} : styles.disabledBtn) }}
                  disabled={!form.agree} onClick={() => { fakeSubmit('credit_education_done'); setPage('done'); }}>
                  Завершить оформление
                </button>
              </div>
            </div>
          </section>
        )}

        {/* ── Credit sub-branch: Auto ── */}
        {page === 'credit_auto' && (
          <section>
            <h2>Автокредит</h2>
            <div style={styles.form}>
              <fieldset style={styles.fieldset}>
                <legend>Данные автомобиля</legend>
                <label style={styles.label}>Марка *
                  <input style={styles.input} type="text" name="carMake" placeholder="Toyota"
                    value={form.carMake} onChange={e => update('carMake', e.target.value)} />
                </label>
                <label style={styles.label}>Модель *
                  <input style={styles.input} type="text" name="carModel" placeholder="Camry"
                    value={form.carModel} onChange={e => update('carModel', e.target.value)} />
                </label>
                <label style={styles.label}>VIN номер *
                  <input style={styles.input} type="text" name="vinNumber" placeholder="JTDKN3DU5A0123456"
                    value={form.vinNumber} onChange={e => update('vinNumber', e.target.value)} />
                </label>
              </fieldset>
              <label style={styles.checkboxLabel}>
                <input type="checkbox" name="agree"
                  checked={form.agree} onChange={e => update('agree', e.target.checked)} />
                Согласие на обработку персональных данных
              </label>
              <div style={styles.actions}>
                <button style={styles.secondaryBtn} onClick={() => setPage('credit_params')}>Назад</button>
                <button style={{ ...styles.primaryBtn, ...(form.agree ? {} : styles.disabledBtn) }}
                  disabled={!form.agree} onClick={() => { fakeSubmit('credit_auto_done'); setPage('done'); }}>
                  Завершить оформление автокредита
                </button>
              </div>
            </div>
          </section>
        )}

        {/* ── Credit sub-branch: General ── */}
        {page === 'credit_general' && (
          <section>
            <h2>Кредит общего назначения</h2>
            <div style={styles.form}>
              <fieldset style={styles.fieldset}>
                <legend>Цель кредита</legend>
                <label style={styles.label}>Опишите цель кредита *
                  <textarea style={{ ...styles.input, minHeight: 80 }} name="loanPurpose"
                    placeholder="Ремонт квартиры, покупка мебели..."
                    value={form.loanPurpose} onChange={e => update('loanPurpose', e.target.value)} />
                </label>
              </fieldset>
              <label style={styles.checkboxLabel}>
                <input type="checkbox" name="agree"
                  checked={form.agree} onChange={e => update('agree', e.target.checked)} />
                Согласие на обработку персональных данных
              </label>
              <div style={styles.actions}>
                <button style={styles.secondaryBtn} onClick={() => setPage('credit_params')}>Назад</button>
                <button style={{ ...styles.primaryBtn, ...(form.agree ? {} : styles.disabledBtn) }}
                  disabled={!form.agree} onClick={() => { fakeSubmit('credit_general_done'); setPage('done'); }}>
                  Завершить оформление кредита
                </button>
              </div>
            </div>
          </section>
        )}

        {/* ══════════════════════════════════════════════ */}
        {/* ══  BRANCH: Mortgage — type selection       ══ */}
        {/* ══════════════════════════════════════════════ */}
        {page === 'mortgage_type' && (
          <section>
            <h2>Параметры ипотеки</h2>
            <div style={styles.form}>
              <fieldset style={styles.fieldset}>
                <legend>Условия ипотеки</legend>
                <label style={styles.label}>Первоначальный взнос *
                  <input style={styles.input} type="number" name="downPayment" placeholder="2000000"
                    value={form.downPayment} onChange={e => update('downPayment', e.target.value)} />
                </label>
                <label style={styles.label}>Срок ипотеки *
                  <select style={styles.input} name="mortgageTerm"
                    value={form.mortgageTerm} onChange={e => update('mortgageTerm', e.target.value)}>
                    <option value="">Выберите срок</option>
                    <option value="120">10 лет</option>
                    <option value="180">15 лет</option>
                    <option value="240">20 лет</option>
                    <option value="360">30 лет</option>
                  </select>
                </label>
                <label style={styles.label}>Тип недвижимости *
                  <select style={styles.input} name="propertyType"
                    value={form.propertyType} onChange={e => update('propertyType', e.target.value)}>
                    <option value="">Выберите тип</option>
                    <option value="primary">Новостройка (первичка)</option>
                    <option value="secondary">Вторичное жилье</option>
                    <option value="parking">Машиноместо / Нежилое</option>
                  </select>
                </label>
              </fieldset>
              <div style={styles.actions}>
                <button style={styles.secondaryBtn} onClick={() => {
                  const backPage: Record<string, Page> = { passport: 'id_passport', phone: 'id_phone', license: 'id_license', gosuslugi: 'id_gosuslugi' };
                  setPage(backPage[idType] || 'id_passport');
                }}>Назад</button>
                <button style={{ ...styles.primaryBtn, ...(!form.propertyType ? styles.disabledBtn : {}) }}
                  disabled={!form.propertyType} onClick={() => { fakeSubmit('mortgage_params'); goToMortgageSubPage(); }}>
                  Далее
                </button>
              </div>
            </div>
          </section>
        )}

        {/* ── Mortgage sub-branch: Primary (новостройка) ── */}
        {page === 'mortgage_primary' && (
          <section>
            <h2>Ипотека: Новостройка</h2>
            <div style={styles.form}>
              <fieldset style={styles.fieldset}>
                <legend>Данные застройщика</legend>
                <label style={styles.label}>Название застройщика *
                  <input style={styles.input} type="text" name="developerName" placeholder="ПИК"
                    value={form.developerName} onChange={e => update('developerName', e.target.value)} />
                </label>
                <label style={styles.label}>Название ЖК *
                  <input style={styles.input} type="text" name="buildingName" placeholder="Саларьево Парк"
                    value={form.buildingName} onChange={e => update('buildingName', e.target.value)} />
                </label>
                <label style={styles.label}>Дата сдачи дома *
                  <input style={styles.input} type="date" name="completionDate"
                    value={form.completionDate} onChange={e => update('completionDate', e.target.value)} />
                </label>
              </fieldset>
              <div style={styles.actions}>
                <button style={styles.secondaryBtn} onClick={() => setPage('mortgage_type')}>Назад</button>
                <button style={styles.primaryBtn} onClick={() => { fakeSubmit('mortgage_primary'); setPage('mortgage_insurance'); }}>
                  Далее: Страхование
                </button>
              </div>
            </div>
          </section>
        )}

        {/* ── Mortgage sub-branch: Secondary (вторичка) ── */}
        {page === 'mortgage_secondary' && (
          <section>
            <h2>Ипотека: Вторичное жилье</h2>
            <div style={styles.form}>
              <fieldset style={styles.fieldset}>
                <legend>Объект недвижимости</legend>
                <label style={styles.label}>Адрес объекта *
                  <textarea style={{ ...styles.input, minHeight: 60 }} name="propertyAddress"
                    placeholder="г. Москва, ул. Новая, д. 5, кв. 12"
                    value={form.propertyAddress} onChange={e => update('propertyAddress', e.target.value)} />
                </label>
              </fieldset>
              <div style={styles.actions}>
                <button style={styles.secondaryBtn} onClick={() => setPage('mortgage_type')}>Назад</button>
                <button style={styles.primaryBtn} onClick={() => { fakeSubmit('mortgage_secondary'); setPage('mortgage_insurance'); }}>
                  Далее: Страхование
                </button>
              </div>
            </div>
          </section>
        )}

        {/* ── Mortgage sub-branch: Parking (нежилое) ── */}
        {page === 'mortgage_parking' && (
          <section>
            <h2>Ипотека: Машиноместо / Нежилое</h2>
            <div style={styles.form}>
              <fieldset style={styles.fieldset}>
                <legend>Нежилое помещение</legend>
                <label style={styles.label}>Тип нежилого помещения *
                  <select style={styles.input} name="nonResidentialType"
                    value={form.nonResidentialType} onChange={e => update('nonResidentialType', e.target.value)}>
                    <option value="">Выберите тип</option>
                    <option value="parking_spot">Машиноместо</option>
                    <option value="storage">Кладовка</option>
                    <option value="commercial">Коммерческое помещение</option>
                  </select>
                </label>
                <label style={styles.label}>Этаж *
                  <input style={styles.input} type="text" name="parkingFloor" placeholder="-1"
                    value={form.parkingFloor} onChange={e => update('parkingFloor', e.target.value)} />
                </label>
                <label style={styles.label}>Площадь (м²) *
                  <input style={styles.input} type="number" name="parkingArea" placeholder="18"
                    value={form.parkingArea} onChange={e => update('parkingArea', e.target.value)} />
                </label>
              </fieldset>
              <div style={styles.actions}>
                <button style={styles.secondaryBtn} onClick={() => setPage('mortgage_type')}>Назад</button>
                <button style={styles.primaryBtn} onClick={() => { fakeSubmit('mortgage_parking'); setPage('mortgage_insurance'); }}>
                  Далее: Страхова��ие
                </button>
              </div>
            </div>
          </section>
        )}

        {/* ── Mortgage: Insurance (common for all mortgage sub-types) ── */}
        {page === 'mortgage_insurance' && (
          <section>
            <h2>Страхование ипотеки</h2>
            <div style={styles.form}>
              <fieldset style={styles.fieldset}>
                <legend>Полис страхования</legend>
                <label style={styles.label}>Страховая компания *
                  <select style={styles.input} name="insuranceCompany"
                    value={form.insuranceCompany} onChange={e => update('insuranceCompany', e.target.value)}>
                    <option value="">Выберите компанию</option>
                    <option value="sberInsurance">СберСтрахование</option>
                    <option value="ingosstrakh">Ингосстрах</option>
                    <option value="reso">РЕСО-Гарантия</option>
                    <option value="alfaInsurance">АльфаСтрахование</option>
                  </select>
                </label>
                <label style={styles.label}>Тип страхования *
                  <select style={styles.input} name="insuranceType"
                    value={form.insuranceType} onChange={e => update('insuranceType', e.target.value)}>
                    <option value="">Выберите тип</option>
                    <option value="property">Только имущество</option>
                    <option value="life">Жизнь и здоровье</option>
                    <option value="full">Комплексное</option>
                  </select>
                </label>
              </fieldset>
              <label style={styles.checkboxLabel}>
                <input type="checkbox" name="agree"
                  checked={form.agree} onChange={e => update('agree', e.target.checked)} />
                Согласие на обработку персональных данных
              </label>
              <div style={styles.actions}>
                <button style={styles.secondaryBtn} onClick={() => {
                  const backPage: Record<string, Page> = { primary: 'mortgage_primary', secondary: 'mortgage_secondary', parking: 'mortgage_parking' };
                  setPage(backPage[form.propertyType] || 'mortgage_type');
                }}>Назад</button>
                <button style={{ ...styles.primaryBtn, ...(form.agree ? {} : styles.disabledBtn) }}
                  disabled={!form.agree} onClick={() => { fakeSubmit('mortgage_insurance_done'); setPage('done'); }}>
                  Завершить оформление ипотеки
                </button>
              </div>
            </div>
          </section>
        )}

        {/* ══════════════════════════════════════════════ */}
        {/* ══  BRANCH: Deposit (no sub-branches)       ══ */}
        {/* ══════════════════════════════════════════════ */}
        {page === 'deposit_params' && (
          <section>
            <h2>Параметры вклада</h2>
            <div style={styles.form}>
              <fieldset style={styles.fieldset}>
                <legend>Условия вклада</legend>
                <label style={styles.label}>Сумма вклада *
                  <input style={styles.input} type="number" name="depositAmount" placeholder="1000000"
                    value={form.depositAmount} onChange={e => update('depositAmount', e.target.value)} />
                </label>
                <label style={styles.label}>Срок вклада *
                  <select style={styles.input} name="depositTerm"
                    value={form.depositTerm} onChange={e => update('depositTerm', e.target.value)}>
                    <option value="">Выберите срок</option>
                    <option value="3">3 месяца</option>
                    <option value="6">6 месяцев</option>
                    <option value="12">12 месяцев</option>
                    <option value="24">24 месяца</option>
                  </select>
                </label>
                <label style={styles.label}>Выплата процентов *
                  <select style={styles.input} name="interestPayout"
                    value={form.interestPayout} onChange={e => update('interestPayout', e.target.value)}>
                    <option value="">Выберите способ</option>
                    <option value="monthly">Ежемесячно</option>
                    <option value="quarterly">Ежеквартально</option>
                    <option value="endOfTerm">В конце срока</option>
                    <option value="capitalize">Капитализация</option>
                  </select>
                </label>
              </fieldset>
              <label style={styles.checkboxLabel}>
                <input type="checkbox" name="autoRenewal"
                  checked={form.autoRenewal as boolean} onChange={e => update('autoRenewal', e.target.checked)} />
                Автопролонгация вклада
              </label>
              <label style={styles.checkboxLabel}>
                <input type="checkbox" name="agree"
                  checked={form.agree} onChange={e => update('agree', e.target.checked)} />
                Согласие на обработку персональных данных
              </label>
              <div style={styles.actions}>
                <button style={styles.secondaryBtn} onClick={() => {
                  const backPage: Record<string, Page> = { passport: 'id_passport', phone: 'id_phone', license: 'id_license', gosuslugi: 'id_gosuslugi' };
                  setPage(backPage[idType] || 'id_passport');
                }}>Назад</button>
                <button style={{ ...styles.primaryBtn, ...(form.agree ? {} : styles.disabledBtn) }}
                  disabled={!form.agree} onClick={() => { fakeSubmit('deposit_done'); setPage('done'); }}>
                  Завершить открытие вклада
                </button>
              </div>
            </div>
          </section>
        )}

        {/* ══════════════════════════════════════════════ */}
        {/* ══  BRANCH: Card (no sub-branches)          ══ */}
        {/* ══════════════════════════════════════════════ */}
        {page === 'card_params' && (
          <section>
            <h2>Параметры карты</h2>
            <div style={styles.form}>
              <fieldset style={styles.fieldset}>
                <legend>Условия карты</legend>
                <label style={styles.label}>Кредитный лимит *
                  <input style={styles.input} type="number" name="cardLimit" placeholder="300000"
                    value={form.cardLimit} onChange={e => update('cardLimit', e.target.value)} />
                </label>
                <label style={styles.label}>Тип карты *
                  <select style={styles.input} name="cardType"
                    value={form.cardType} onChange={e => update('cardType', e.target.value)}>
                    <option value="">Выберите тип</option>
                    <option value="classic">Classic</option>
                    <option value="gold">Gold</option>
                    <option value="platinum">Platinum</option>
                    <option value="black">Black</option>
                  </select>
                </label>
              </fieldset>
              <fieldset style={styles.fieldset}>
                <legend>Доставка</legend>
                <label style={styles.label}>Адрес доставки
                  <input style={styles.input} type="text" name="deliveryAddress"
                    placeholder="г. Москва, ул. Примерная, д. 1"
                    value={form.deliveryAddress} onChange={e => update('deliveryAddress', e.target.value)} />
                </label>
              </fieldset>
              <label style={styles.checkboxLabel}>
                <input type="checkbox" name="agree"
                  checked={form.agree} onChange={e => update('agree', e.target.checked)} />
                Согласие на обработку персональных данных
              </label>
              <div style={styles.actions}>
                <button style={styles.secondaryBtn} onClick={() => {
                  const backPage: Record<string, Page> = { passport: 'id_passport', phone: 'id_phone', license: 'id_license', gosuslugi: 'id_gosuslugi' };
                  setPage(backPage[idType] || 'id_passport');
                }}>Назад</button>
                <button style={{ ...styles.primaryBtn, ...(form.agree ? {} : styles.disabledBtn) }}
                  disabled={!form.agree} onClick={() => { fakeSubmit('card_done'); setPage('done'); }}>
                  Завершить оформление карты
                </button>
              </div>
            </div>
          </section>
        )}

        {/* ── Done (COMMON) ── */}
        {page === 'done' && (
          <section style={styles.doneSection}>
            <div style={styles.doneIcon}>&#10003;</div>
            <h2>Заявка оформлена!</h2>
            <p>Номер заявки: {Math.random().toString(36).substring(2, 10).toUpperCase()}</p>
            <p>{form.lastName} {form.firstName}, ваша заявка на {productLabel} принята.</p>
            <button style={styles.primaryBtn} onClick={() => { setPage('products'); setProduct(''); setIdType(''); }}>
              Новая заявка
            </button>
          </section>
        )}

      </main>
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  app: {
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    maxWidth: 800, margin: '0 auto', padding: '0 20px', color: '#333',
  },
  header: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '16px 0', borderBottom: '2px solid #1565c0', marginBottom: 24,
  },
  logo: { fontSize: 22, fontWeight: 700, color: '#1565c0' },
  nav: { display: 'flex', gap: 8 },
  navBtn: {
    padding: '8px 16px', border: '1px solid #1565c0', borderRadius: 6,
    background: '#fff', color: '#1565c0', cursor: 'pointer', fontSize: 14,
  },
  main: { paddingBottom: 60 },
  cards: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 20 },
  card: {
    padding: 20, border: '2px solid #e0e0e0', borderRadius: 10,
    cursor: 'pointer', transition: 'border-color 0.2s',
  },
  cardSelected: { borderColor: '#1565c0', background: '#e3f2fd' },
  cardDesc: { margin: '8px 0 0', fontSize: 13, color: '#666' },
  idCards: { display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 10 },
  idCard: {
    padding: '12px 8px', border: '2px solid #e0e0e0', borderRadius: 8,
    cursor: 'pointer', textAlign: 'center' as const,
    display: 'flex', flexDirection: 'column' as const, alignItems: 'center', gap: 6,
  },
  form: { display: 'flex', flexDirection: 'column', gap: 20 },
  fieldset: {
    border: '1px solid #e0e0e0', borderRadius: 8, padding: 16,
    display: 'flex', flexDirection: 'column', gap: 12,
  },
  label: { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14, fontWeight: 500 },
  input: {
    padding: '10px 12px', border: '1px solid #ccc', borderRadius: 6,
    fontSize: 14, fontWeight: 400,
  },
  checkboxLabel: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 },
  actions: { display: 'flex', justifyContent: 'space-between', gap: 12 },
  primaryBtn: {
    padding: '12px 28px', border: 'none', borderRadius: 8,
    backgroundColor: '#1565c0', color: '#fff', fontSize: 15,
    fontWeight: 600, cursor: 'pointer',
  },
  secondaryBtn: {
    padding: '12px 28px', border: '1px solid #ccc', borderRadius: 8,
    background: '#fff', fontSize: 15, cursor: 'pointer',
  },
  disabledBtn: { opacity: 0.4, cursor: 'not-allowed' },
  doneSection: { textAlign: 'center', padding: '40px 0' },
  doneIcon: {
    width: 60, height: 60, borderRadius: '50%', backgroundColor: '#4CAF50',
    color: '#fff', fontSize: 32, lineHeight: '60px', margin: '0 auto 16px',
  },
};
