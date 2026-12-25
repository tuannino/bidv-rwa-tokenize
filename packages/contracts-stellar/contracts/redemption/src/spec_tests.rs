#![cfg(test)]

use super::*;
use soroban_sdk::testutils::Address as _;
use wpt_token::{WptToken, WptTokenClient};

const RATE_PER_WPT: i128 = 10_000;

struct Ctx<'a> {
    admin: Address,
    inv: Address,
    wpt: WptTokenClient<'a>,
    vnd: WptTokenClient<'a>,
    red: RedemptionClient<'a>,
    red_id: Address,
}

fn setup(env: &Env, wpt_amount: i128, treasury: i128) -> Ctx<'static> {
    let admin = Address::generate(env);
    let inv = Address::generate(env);

    let wpt_id = env.register(WptToken, ());
    let wpt = WptTokenClient::new(env, &wpt_id);
    wpt.initialize(
        &admin,
        &7u32,
        &soroban_sdk::String::from_str(env, "Wind Project Token"),
        &soroban_sdk::String::from_str(env, "WPT"),
    );

    let vnd_id = env.register(WptToken, ());
    let vnd = WptTokenClient::new(env, &vnd_id);
    vnd.initialize(
        &admin,
        &7u32,
        &soroban_sdk::String::from_str(env, "Tokenized VND"),
        &soroban_sdk::String::from_str(env, "VNDB"),
    );

    let red_id = env.register(Redemption, ());
    let red = RedemptionClient::new(env, &red_id);
    red.initialize(&admin, &wpt_id, &vnd_id, &(RATE_PER_WPT * SCALE));

    for who in [&inv, &red_id] {
        wpt.set_authorized(who, &true);
        vnd.set_authorized(who, &true);
    }

    if wpt_amount > 0 {
        wpt.mint(&inv, &wpt_amount);
    }
    if treasury > 0 {
        vnd.mint(&red_id, &treasury);
    }

    Ctx { admin, inv, wpt, vnd, red, red_id }
}

#[test]
fn p12_1_rate_readable_and_updatable() {
    let env = Env::default();
    env.mock_all_auths();
    let c = setup(&env, 100, 2_000_000);

    assert_eq!(c.red.rate(), RATE_PER_WPT * SCALE);

    c.red.set_rate(&(12_000i128 * SCALE));
    assert_eq!(c.red.rate(), 12_000i128 * SCALE);
    let _ = &c.admin;
}

#[test]
fn p12_2_negative_rate_rejected() {
    let env = Env::default();
    env.mock_all_auths();
    let c = setup(&env, 100, 2_000_000);

    assert!(c.red.try_set_rate(&-1).is_err(), "tỷ giá âm phải bị từ chối");
}

#[test]
fn p12_3_preview_uses_scale() {
    let env = Env::default();
    env.mock_all_auths();
    let c = setup(&env, 100, 2_000_000);

    assert_eq!(c.red.preview(&100), 1_000_000);
}

#[test]
fn p12_4_redeem_burns_wpt_and_pays_vndb() {
    let env = Env::default();
    env.mock_all_auths();
    let c = setup(&env, 100, 2_000_000);

    let out = c.red.redeem(&c.inv, &100);

    assert_eq!(out, 1_000_000);
    assert_eq!(c.wpt.balance(&c.inv), 0, "WPT phải bị đốt hết");
    assert_eq!(c.wpt.total_supply(), 0, "tổng cung phải giảm");
    assert_eq!(c.vnd.balance(&c.inv), 1_000_000);
}

#[test]
fn p12_5_partial_redeem_keeps_remainder() {
    let env = Env::default();
    env.mock_all_auths();
    let c = setup(&env, 100, 2_000_000);

    let out = c.red.redeem(&c.inv, &40);

    assert_eq!(out, 400_000);
    assert_eq!(c.wpt.balance(&c.inv), 60);
    assert_eq!(c.wpt.total_supply(), 60);
}

#[test]
fn p12_6_treasury_decreases_by_paid_amount() {
    let env = Env::default();
    env.mock_all_auths();
    let c = setup(&env, 100, 2_000_000);

    c.red.redeem(&c.inv, &50);

    assert_eq!(c.vnd.balance(&c.red_id), 2_000_000 - 500_000);
}

#[test]
fn p12_7_no_approve_needed_unlike_evm() {
    let env = Env::default();
    env.mock_all_auths();
    let c = setup(&env, 100, 2_000_000);

    assert_eq!(
        c.wpt.allowance(&c.inv, &c.red_id),
        0,
        "cố ý không approve"
    );

    assert_eq!(c.red.redeem(&c.inv, &100), 1_000_000);
    assert_eq!(c.wpt.balance(&c.inv), 0);
}

#[test]
fn p12_8_paused_blocks_redeem() {
    let env = Env::default();
    env.mock_all_auths();
    let c = setup(&env, 100, 2_000_000);

    c.red.set_paused(&true);

    assert!(c.red.try_redeem(&c.inv, &100).is_err(), "phải lỗi Paused");
    assert_eq!(c.wpt.balance(&c.inv), 100, "không được đốt WPT khi bị chặn");
}

#[test]
fn p12_9_unpause_restores_redeem() {
    let env = Env::default();
    env.mock_all_auths();
    let c = setup(&env, 100, 2_000_000);

    c.red.set_paused(&true);
    c.red.set_paused(&false);

    assert_eq!(c.red.redeem(&c.inv, &100), 1_000_000);
}

#[test]
fn p12_10_negative_amount_rejected() {
    let env = Env::default();
    env.mock_all_auths();
    let c = setup(&env, 100, 2_000_000);

    assert!(c.red.try_redeem(&c.inv, &-1).is_err());
}

#[test]
fn p12_11_insufficient_treasury_rejected_without_burning() {
    let env = Env::default();
    env.mock_all_auths();
    let c = setup(&env, 100, 1_000);

    assert!(
        c.red.try_redeem(&c.inv, &100).is_err(),
        "phải lỗi InsufficientTreasury"
    );
    assert_eq!(
        c.wpt.balance(&c.inv),
        100,
        "thất bại thì WPT KHÔNG được đốt"
    );
    assert_eq!(c.wpt.total_supply(), 100);
}

#[test]
fn p12_12_redeem_more_than_balance_rejected() {
    let env = Env::default();
    env.mock_all_auths();
    let c = setup(&env, 100, 2_000_000);

    assert!(
        c.red.try_redeem(&c.inv, &101).is_err(),
        "vượt số dư WPT phải lỗi"
    );
}

#[test]
fn p12_13_initialize_only_once() {
    let env = Env::default();
    env.mock_all_auths();
    let c = setup(&env, 100, 2_000_000);

    assert!(c
        .red
        .try_initialize(&c.admin, &c.red_id, &c.red_id, &1)
        .is_err());
}
