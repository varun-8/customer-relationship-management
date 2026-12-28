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
    assert not errors, errors
    print('Page failure and retry passed')
    browser.close()
