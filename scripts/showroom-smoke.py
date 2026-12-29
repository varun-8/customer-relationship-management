"""Run against the dedicated, empty CI showroom only."""
import os
import re
from playwright.sync_api import sync_playwright, expect

assert re.fullmatch(r'mongodb://127\.0\.0\.1:\d+/show_test', os.environ['MONGODB_URI'])
password = os.environ['ADMIN_PASSWORD']
errors = []


def focus_inside(dialog):
    expect(dialog).to_be_visible()
    dialog.page.wait_for_function(
        '(d) => d.contains(document.activeElement)', arg=dialog.element_handle(), timeout=5000)
    for key in ('Shift+Tab', 'Tab'):
        dialog.page.keyboard.press(key)
        assert dialog.evaluate('d => d.contains(document.activeElement)')


def steps(dialog, lost=False):
    dialog.get_by_text('Next: Material Specs').click()
    dialog.get_by_text('Next: Quotation & Stage').click()
    if lost:
        dialog.locator('select').select_option('Lost')
    dialog.get_by_text('Next: Follow-up & Notes').click()


with sync_playwright() as w:
    browser = w.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    page = browser.new_page(viewport=dict(width=1366, height=768))
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.route('**/*', lambda route: route.continue_() if re.match(
        r'http://(localhost|127\.0\.0\.1):', route.request.url) else route.abort())
    page.goto('http://localhost:5173', timeout=90000)
    page.locator('input').nth(0).fill('vasantham', timeout=90000)
    page.locator('input').nth(1).fill(password)
    with page.expect_response('**/api/auth/login') as login:
        page.locator('input').nth(1).press('Enter')
    token = login.value.json()['data']['token']
    menu = page.get_by_text('Customers & Leads', exact=True).first
    menu.wait_for(timeout=90000)
    # A fresh owner session shows a delayed monthly or annual prompt.
    page.get_by_role('dialog', name='AI business report').get_by_text('Maybe later', exact=True).click()
    menu.click()
    add = page.get_by_text('Add Customer', exact=True).first
    new = page.get_by_role('dialog', name='New customer')
    name = 'e.g. Rajesh Kumar'
    add.click()
    focus_inside(new)
    new.get_by_text('Cancel', exact=True).click()
    expect(new).to_be_hidden()
    add.click()
    new.get_by_placeholder(name).fill('Discard me')
    page.keyboard.press('Control+k')
    expect(new.get_by_placeholder(name)).to_be_focused()
    page.keyboard.press('Escape')
    discard = page.get_by_role('dialog', name='Discard Unsaved Changes?')
    focus_inside(discard)
    page.keyboard.press('Escape')
    focus_inside(new)
    expect(new.get_by_placeholder(name)).to_have_value('Discard me')
    page.keyboard.press('Escape')
    discard.get_by_text('Discard', exact=True).click()
    expect(new).to_be_hidden()
    print('Cancel and keyboard discard passed')
    add.click()
    new.get_by_placeholder(name).fill('Browser Test')
    new.get_by_placeholder('10-digit mobile number').fill('9123456789')
    new.locator('select').nth(2).select_option('Vasantham Admin')
    steps(new)
    new.get_by_text('Register customer').click()
    expect(new).to_be_hidden(timeout=10000)
    edit = page.get_by_role('dialog', name='Edit customer')
    page.locator('[title="Edit Customer"]').first.click()
    edit.get_by_placeholder(name).fill('Browser Edited')
    steps(edit)
    edit.get_by_text('Save customer').click()
    expect(edit).to_be_hidden()
    page.locator('[title="Edit Customer"]').first.click()
    expect(edit.get_by_placeholder(name)).to_have_value('Browser Edited')
    steps(edit, lost=True)
    edit.get_by_text('Save customer').click()
    lost = page.get_by_role('dialog', name=re.compile('Record Lost Sale'))
    focus_inside(lost)
    page.keyboard.press('Control+k')
    focus_inside(lost)
    page.keyboard.press('Escape')
    expect(lost).to_be_hidden()
    expect(edit).to_be_hidden()
    expect(page.locator('tbody')).to_contain_text('Lost')
    print('Create, update, reopen and nested lost dialog passed')
    rows = [dict(customerName=f'Pagination {i}', phone=f'90000000{i:02}', customerType='Architect',
                 salesperson='Vasantham Admin', status='Quotation', quotationValue=120000)
            for i in range(12)]
    result = page.request.post('http://127.0.0.1:5000/api/customers/bulk-import',
                               headers={'Authorization': 'Bearer ' + token}, data={'rows': rows})
    assert result.ok, result.status
    search = page.get_by_placeholder('Search by customer name, ID, phone...')
    search.fill('Pagination')
    expect(page.locator('.pagination-container')).to_contain_text('of 12 customer records', timeout=15000)
    # Import can trigger an SSE refresh of page one while the search settles.
    # Fail only the requested second page, leaving unrelated refreshes intact.
    pattern = re.compile(r'/api/customers\?(?:[^&]*&)*page=2(?:&|$)')
    page.route(pattern, lambda route: route.abort())
    with page.expect_event("requestfailed", predicate=lambda request: bool(pattern.search(request.url))):
        page.get_by_role('button', name='Next page').click()
    expect(page.get_by_text('Unable to Reach CRM Server')).to_be_visible(timeout=15000)
    expect(page.locator('.pagination-container')).to_be_hidden()
    expect(page.locator('[title="Edit Customer"]')).to_have_count(0)
    page.unroute(pattern)
    page.get_by_role('button', name=re.compile('Retry')).first.click()
    expect(page.locator('.pagination-container')).to_contain_text('Showing 11 to 12 of 12')
    expect(page.locator('[title="Edit Customer"]')).to_have_count(2)
    expect(search).to_have_value('Pagination')
    sort = page.locator('th').filter(has_text='CUSTOMER NAME')
    sort.get_by_role('button').press('Enter')
    expect(sort).to_have_attribute('aria-sort', re.compile('ascending|descending'))

    def click(label):
        page.get_by_text(label, exact=True).first.click()

    click('Reports & PDF Center')
    click('Leads & Pipeline')
    table = page.locator('.report-data-table tbody')
    expect(table).to_contain_text('Pagination')
    block = '**/api/lost-sales?*'
    lost_tab = page.get_by_text('Lost Sales Intel', exact=True).last
    page.route(block, lambda route: route.abort())
    lost_tab.click()
    expect(page.get_by_text('Report unavailable.')).to_be_visible(timeout=15000)
    csv = page.locator('[title="Download Raw Data as CSV Spreadsheet"]')
    expect(csv).to_be_disabled()
    expect(page.locator('body')).not_to_contain_text('Pagination')
    page.unroute(block)
    click('Retry')
    expect(table).to_contain_text('Browser Edited')
    with page.expect_download() as download:
        csv.click()
    content = download.value.path().read_text(encoding='utf-8-sig')
    assert 'Browser Edited' in content and 'Pagination' not in content
    assert 'Local Competitor' not in content and 'Price High' not in content
    click('Leads & Pipeline')
    expect(table).to_contain_text('Pagination')
    held = []
    page.route(block, lambda route: held.append(route))
    with page.expect_request(block):
        lost_tab.click()
    click('Leads & Pipeline')
    expect(table).to_contain_text('Pagination')
    held[0].fulfill(status=200, json={'success': True, 'lostSales': []})
    page.unroute(block)
    expect(table).to_contain_text('Pagination')
    print('Report failure, retry, CSV and delayed response passed')
    from datetime import date, timedelta
    for i, offset in enumerate([-1, 0, 0, 1]):
        day = (date.today() + timedelta(days=offset)).isoformat()
        record = dict(rows[0], customerName=f'Audit Call {i}', phone=f'900012345{i}',
                      nextFollowUp=day, quotationValue=410000, leadTemperature='Hot')
        res = page.request.post('http://127.0.0.1:5000/api/customers',
                                headers={'Authorization': 'Bearer ' + token}, data={'data': record})
        assert res.ok, res.status
    click('Follow-up Logs')
    page.locator('select').filter(has=page.locator('option[value=this_month]')).select_option('all')
    page.locator('select').filter(has=page.locator('option[value=overdue]')).select_option('overdue')
    for value in ('Audit Call 0', 'Overdue', 'HOT', (date.today() - timedelta(days=1)).isoformat()):
        expect(table).to_contain_text(value)
    click('Follow-up Sheet')
    field = page.get_by_placeholder('Search by customer name, phone, requirement...')
    expect(page.locator('body')).to_contain_text('Audit Call 1')
    field.fill('no-match')
    expect(page.get_by_text('No follow-up records found')).to_be_visible()
    field.fill('')
    for i in (1, 2):
        expect(page.locator('body')).to_contain_text(f'Audit Call {i}')
    print('Scheduled dates, priority and clearing search passed')
    block = '**/api/followups?*'
    page.route(block, lambda route: route.abort())
    page.get_by_role('button', name=re.compile('Later')).first.click()
    expect(page.get_by_text('Unable to Load Follow-up Schedule')).to_be_visible(timeout=15000)
    expect(page.locator('body')).not_to_contain_text('Audit Call 1')
    page.unroute(block)
    page.get_by_role('button', name=re.compile('Retry')).first.click()
    expect(page.get_by_text('No follow-up records found')).to_be_visible()
    click('Daily Showroom KPI')
    expect(page.locator('.kpi-stat-value').first).to_be_visible()
    block = '**/api/kpi/day-performance?*'
    page.route(block, lambda route: route.abort())
    click('Yesterday')
    expect(page.get_by_text('Unable to Load KPI Performance Data')).to_be_visible(timeout=15000)
    expect(page.locator('.kpi-stat-value')).to_have_count(0)
    page.unroute(block)
    page.get_by_role('button', name=re.compile('Retry')).first.click()
    expect(page.locator('.kpi-stat-value').first).to_be_visible()
    assert not errors, errors
    print('Page failure and retry passed')
    browser.close()
